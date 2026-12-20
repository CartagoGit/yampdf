//go:build windows

package yampdf

import (
	"os"
	"syscall"
	"unsafe"
)

var cacheSecurityDLL = syscall.NewLazyDLL("advapi32.dll")
var cacheGetSecurityInfo = cacheSecurityDLL.NewProc("GetSecurityInfo")
var cacheGetAce = cacheSecurityDLL.NewProc("GetAce")
var cacheValidSID = cacheSecurityDLL.NewProc("IsValidSid")
var cacheValidACL = cacheSecurityDLL.NewProc("IsValidAcl")

func trustedCacheSID(sid *syscall.SID, user string) bool {
	if sid == nil {
		return false
	}
	valid, _, _ := cacheValidSID.Call(uintptr(unsafe.Pointer(sid)))
	if valid == 0 {
		return false
	}
	value, err := sid.String()
	return err == nil && (value == user || value == "S-1-5-18" || value == "S-1-5-32-544" ||
		value == "S-1-5-80-956008885-3418522649-1831038044-1853292631-2271478464")
}

func secureCacheObject(path string, _ os.FileInfo, ancestor bool) bool {
	token, err := syscall.OpenCurrentProcessToken()
	if err != nil {
		return false
	}
	defer token.Close()
	principal, err := token.GetTokenUser()
	if err != nil {
		return false
	}
	user, err := principal.User.Sid.String()
	if err != nil {
		return false
	}
	name, err := syscall.UTF16PtrFromString(path)
	if err != nil {
		return false
	}
	// Open the object itself, including directories, without following reparse points.
	const readControlAndAttributes = 0x00020080
	const backupAndOpenReparse = 0x02200000
	handle, err := syscall.CreateFile(name, readControlAndAttributes, 7, nil, syscall.OPEN_EXISTING, backupAndOpenReparse, 0)
	if err != nil {
		return false
	}
	defer syscall.CloseHandle(handle)
	var info syscall.ByHandleFileInformation
	if syscall.GetFileInformationByHandle(handle, &info) != nil || info.FileAttributes&0x400 != 0 {
		return false
	}
	var owner *syscall.SID
	var acl unsafe.Pointer
	var descriptor uintptr
	// SE_FILE_OBJECT=1, OWNER_SECURITY_INFORMATION|DACL_SECURITY_INFORMATION=5.
	status, _, _ := cacheGetSecurityInfo.Call(uintptr(handle), 1, 5, uintptr(unsafe.Pointer(&owner)), 0,
		uintptr(unsafe.Pointer(&acl)), 0, uintptr(unsafe.Pointer(&descriptor)))
	if descriptor != 0 {
		defer syscall.LocalFree(syscall.Handle(descriptor))
	}
	if status != 0 || owner == nil || acl == nil || !trustedCacheSID(owner, user) {
		return false
	}
	valid, _, _ := cacheValidACL.Call(uintptr(acl))
	if valid == 0 {
		return false
	}
	// ACL header's AceCount occupies bytes 4–5. Reject unexpected ACE layouts.
	count := *(*uint16)(unsafe.Add(acl, 4))
	if count > 4096 {
		return false
	}
	const replaceRights = 0x40 | 0x10000 | 0x40000 | 0x80000 | 0x40000000 | 0x10000000 | 0x02000000
	rights := uint32(replaceRights)
	if !ancestor {
		rights |= 0x2 | 0x4 | 0x10 | 0x100
	}
	for index := uint16(0); index < count; index++ {
		var ace unsafe.Pointer
		ok, _, _ := cacheGetAce.Call(uintptr(acl), uintptr(index), uintptr(unsafe.Pointer(&ace)))
		if ok == 0 || ace == nil {
			return false
		}
		header := (*[4]byte)(ace)
		if header[0] == 1 || header[1]&0x08 != 0 { // Deny or inherit-only ACE.
			continue
		}
		aceSize := int(header[2]) | int(header[3])<<8
		if header[0] != 0 || aceSize < 16 {
			return false
		}
		if 16+4*int(*(*byte)(unsafe.Add(ace, 9))) > aceSize {
			return false
		}
		mask := *(*uint32)(unsafe.Add(ace, 4))
		if mask&rights != 0 && !trustedCacheSID((*syscall.SID)(unsafe.Add(ace, 8)), user) {
			return false
		}
	}
	return true
}
