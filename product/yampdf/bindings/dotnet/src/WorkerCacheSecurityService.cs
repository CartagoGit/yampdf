using System.Runtime.InteropServices;
using System.Runtime.Versioning;
using System.Security.AccessControl;
using System.Security.Principal;

namespace YamPdf;

/// <summary>Protects managed executable paths against replacement by other local principals.</summary>
internal static class WorkerCacheSecurityService
{
    private const ushort TypeMask = 0xf000;
    private const ushort DirectoryType = 0x4000;
    private const ushort FileType = 0x8000;
    private const ushort ForeignWrite = 0x12;
    private const ushort Sticky = 0x200;

    public static bool Validate(string path, bool directory, bool managed)
    {
        FileAttributes attributes;
        try { attributes = File.GetAttributes(path); }
        catch (FileNotFoundException) { return false; }
        catch (DirectoryNotFoundException) { return false; }
        if ((attributes & FileAttributes.ReparsePoint) != 0 || ((attributes & FileAttributes.Directory) != 0) != directory)
            throw UnsafePath();
        if (OperatingSystem.IsWindows()) ValidateWindows(path, directory, managed);
        else ValidateUnix(path, directory, managed);
        return true;
    }

    public static void CreateDirectory(string path)
    {
        if (Validate(path, directory: true, managed: true)) return;
        if (OperatingSystem.IsWindows()) CreateWindowsDirectory(path);
        else Directory.CreateDirectory(path, UnixFileMode.UserRead | UnixFileMode.UserWrite | UnixFileMode.UserExecute);
        if (!Validate(path, directory: true, managed: true)) throw UnsafePath();
    }

    private static IOException UnsafePath() => new("Worker cache path is not protected from other local users.");

    private static void ValidateUnix(string path, bool directory, bool managed)
    {
        var owner = GetEffectiveUserId();
        uint uid;
        ushort mode;
        if (OperatingSystem.IsLinux())
        {
            // statx is the fixed-layout Linux kernel ABI on both admitted architectures.
            // Invoke the system call directly because older musl libc exports no wrapper.
            var syscall = RuntimeInformation.ProcessArchitecture switch
            {
                Architecture.X64 => 332,
                Architecture.Arm64 => 291,
                _ => throw new PlatformNotSupportedException("Unsupported Linux cache metadata architecture."),
            };
            const uint fields = 0x0b; // STATX_TYPE | STATX_MODE | STATX_UID
            if (LinuxStatx(syscall, -100, path, 0x100, fields, out var metadata) != 0 || (metadata.Mask & fields) != fields)
                throw UnsafePath();
            uid = metadata.Uid;
            mode = metadata.Mode;
        }
        else if (OperatingSystem.IsMacOS())
        {
            // The Darwin 64-bit inode stat layout is shared by x64 and arm64.
            DarwinMetadata metadata;
            var result = RuntimeInformation.ProcessArchitecture switch
            {
                Architecture.X64 => DarwinStatX64(path, out metadata),
                Architecture.Arm64 => DarwinStatArm64(path, out metadata),
                _ => throw new PlatformNotSupportedException("Unsupported macOS cache metadata architecture."),
            };
            if (result != 0) throw UnsafePath();
            uid = metadata.Uid;
            mode = metadata.Mode;
        }
        else throw new PlatformNotSupportedException("Unsupported cache metadata platform.");

        if ((mode & TypeMask) != (directory ? DirectoryType : FileType)
            || (managed ? uid != owner : uid != owner && uid != 0)
            || ((mode & ForeignWrite) != 0 && (managed || !directory || (mode & Sticky) == 0)))
            throw UnsafePath();
    }

    [StructLayout(LayoutKind.Explicit, Size = 256)]
    private struct LinuxMetadata
    {
        [FieldOffset(0)] public uint Mask;
        [FieldOffset(20)] public uint Uid;
        [FieldOffset(28)] public ushort Mode;
    }

    [StructLayout(LayoutKind.Explicit, Size = 144)]
    private struct DarwinMetadata
    {
        [FieldOffset(4)] public ushort Mode;
        [FieldOffset(16)] public uint Uid;
    }

    [DllImport("libc", EntryPoint = "geteuid")]
    private static extern uint GetEffectiveUserId();

    [DllImport("libc", EntryPoint = "syscall", SetLastError = true)]
    private static extern long LinuxStatx(long number, int directory, [MarshalAs(UnmanagedType.LPUTF8Str)] string path, int flags, uint mask, out LinuxMetadata metadata);

    [DllImport("libc", EntryPoint = "lstat$INODE64", SetLastError = true)]
    private static extern int DarwinStatX64([MarshalAs(UnmanagedType.LPUTF8Str)] string path, out DarwinMetadata metadata);

    [DllImport("libc", EntryPoint = "lstat", SetLastError = true)]
    private static extern int DarwinStatArm64([MarshalAs(UnmanagedType.LPUTF8Str)] string path, out DarwinMetadata metadata);

    [SupportedOSPlatform("windows")]
    private static SecurityIdentifier CurrentUser()
    {
        using var identity = WindowsIdentity.GetCurrent();
        return identity.User ?? throw UnsafePath();
    }

    [SupportedOSPlatform("windows")]
    private static bool Privileged(SecurityIdentifier sid) => sid.IsWellKnown(WellKnownSidType.LocalSystemSid)
        || sid.IsWellKnown(WellKnownSidType.BuiltinAdministratorsSid)
        || sid.Value == "S-1-5-80-956008885-3418522649-1831038044-1853292631-2271478464";

    [SupportedOSPlatform("windows")]
    private static void ValidateWindows(string path, bool directory, bool managed)
    {
        const AccessControlSections sections = AccessControlSections.Owner | AccessControlSections.Access;
        FileSystemSecurity security = directory ? new DirectoryInfo(path).GetAccessControl(sections) : new FileInfo(path).GetAccessControl(sections);
        var descriptor = new RawSecurityDescriptor(security.GetSecurityDescriptorBinaryForm(), 0);
        var owner = descriptor.Owner;
        var current = CurrentUser();
        var acl = descriptor.DiscretionaryAcl;
        if (owner is null || (!owner.Equals(current) && !Privileged(owner)) || acl is null || acl.Count > 4096) throw UnsafePath();
        const int replacement = 0x40 | 0x10000 | 0x40000 | 0x80000 | 0x40000000 | 0x10000000 | 0x02000000;
        var rights = managed ? replacement | 0x2 | 0x4 | 0x10 | 0x100 : replacement;
        foreach (GenericAce entry in acl)
        {
            if (entry is not CommonAce ace || ace.IsCallback) throw UnsafePath();
            if (ace.AceQualifier == AceQualifier.AccessDenied) continue;
            if (ace.AceQualifier != AceQualifier.AccessAllowed) throw UnsafePath();
            if ((ace.AccessMask & rights) == 0 || ace.SecurityIdentifier.Equals(current) || Privileged(ace.SecurityIdentifier)) continue;
            if (!managed && (ace.AceFlags & AceFlags.InheritOnly) != 0) continue;
            if (ace.SecurityIdentifier.IsWellKnown(WellKnownSidType.CreatorOwnerSid) && owner.Equals(current)) continue;
            throw UnsafePath();
        }
    }

    [SupportedOSPlatform("windows")]
    private static void CreateWindowsDirectory(string path)
    {
        var security = new DirectorySecurity();
        var current = CurrentUser();
        security.SetOwner(current);
        security.SetAccessRuleProtection(true, false);
        foreach (var sid in new[] { current, new SecurityIdentifier(WellKnownSidType.LocalSystemSid, null), new SecurityIdentifier(WellKnownSidType.BuiltinAdministratorsSid, null) })
            security.AddAccessRule(new FileSystemAccessRule(sid, FileSystemRights.FullControl,
                InheritanceFlags.ContainerInherit | InheritanceFlags.ObjectInherit, PropagationFlags.None, AccessControlType.Allow));
        new DirectoryInfo(path).Create(security);
    }
}
