# Lock only the Zyro Local Chromium app window on Windows.
Add-Type @"
using System;
using System.Text;
using System.Runtime.InteropServices;
public class ZyroWindow {
  public delegate bool EnumCallback(IntPtr hwnd, IntPtr param);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumCallback cb, IntPtr p);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder text, int max);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint id);
  [DllImport("user32.dll")] public static extern int GetWindowLong(IntPtr h, int index);
  [DllImport("user32.dll")] public static extern int SetWindowLong(IntPtr h, int index, int value);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int cx, int cy, uint flags);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int command);
  [DllImport("user32.dll")] public static extern bool IsZoomed(IntPtr h);
}
"@
for ($i = 0; $i -lt 30; $i++) {
  $script:locked = $false
  [ZyroWindow]::EnumWindows({
    param($handle,$unused)
    $text = New-Object System.Text.StringBuilder 256
    [void][ZyroWindow]::GetWindowText($handle,$text,256)
    if ($text.ToString() -ne 'Zyro Local') { return $true }
    [uint32]$owner = 0
    [void][ZyroWindow]::GetWindowThreadProcessId($handle,[ref]$owner)
    $process = Get-Process -Id $owner -ErrorAction SilentlyContinue
    if ($process.ProcessName -notin @('chrome','msedge','brave')) { return $true }
    if ([ZyroWindow]::IsZoomed($handle)) { [void][ZyroWindow]::ShowWindow($handle,9) }
    $style = [ZyroWindow]::GetWindowLong($handle,-16)
    # Remove WS_MAXIMIZEBOX and WS_THICKFRAME, retain minimize and close.
    [void][ZyroWindow]::SetWindowLong($handle,-16,($style -band (-bnot 0x00050000)))
    [void][ZyroWindow]::SetWindowPos($handle,[IntPtr]::Zero,0,0,780,540,0x36)
    $script:locked = $true
    return $false
  },[IntPtr]::Zero) | Out-Null
  if ($script:locked) { break }
  Start-Sleep -Milliseconds 200
}
