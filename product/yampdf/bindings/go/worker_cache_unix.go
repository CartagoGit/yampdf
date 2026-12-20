//go:build linux || darwin

package yampdf

import (
	"os"
	"syscall"
)

func secureCacheObject(_ string, info os.FileInfo, ancestor bool) bool {
	stat, ok := info.Sys().(*syscall.Stat_t)
	if !ok {
		return false
	}
	uid := uint32(os.Geteuid())
	if ancestor {
		// A trusted sticky directory such as /tmp protects a user-owned child.
		return (stat.Uid == uid || stat.Uid == 0) &&
			(info.Mode().Perm()&0022 == 0 || info.Mode()&os.ModeSticky != 0)
	}
	return stat.Uid == uid && info.Mode().Perm()&0022 == 0
}
