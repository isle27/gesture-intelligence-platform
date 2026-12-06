Unicode true
Name "Kinetic Interface"
!ifndef ARTIFACT_DIR
!define ARTIFACT_DIR "dist/windows-x64"
!endif
OutFile "${ARTIFACT_DIR}\Kinetic-Interface-Setup.exe"
InstallDir "$LOCALAPPDATA\Programs\Kinetic Interface"
RequestExecutionLevel user
SetCompressor zlib
Icon "..\public\kinetic.ico"
UninstallIcon "..\public\kinetic.ico"

Page instfiles
UninstPage uninstConfirm
UninstPage instfiles

Section "Kinetic Interface"
  SetShellVarContext current
  SetOutPath "$INSTDIR"
  File /r "${ARTIFACT_DIR}\Kinetic Interface\*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateDirectory "$SMPROGRAMS\Kinetic Interface"
  CreateShortCut "$SMPROGRAMS\Kinetic Interface\Kinetic Interface.lnk" "$INSTDIR\Kinetic Interface.exe"
  CreateShortCut "$SMPROGRAMS\Kinetic Interface\Uninstall.lnk" "$INSTDIR\Uninstall.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\KineticInterface" "DisplayName" "Kinetic Interface"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\KineticInterface" "DisplayIcon" "$INSTDIR\Kinetic Interface.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\KineticInterface" "UninstallString" '$\"$INSTDIR\Uninstall.exe$\"'
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\KineticInterface" "NoModify" 1
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\KineticInterface" "NoRepair" 1
SectionEnd

Section "Uninstall"
  SetShellVarContext current
  Delete "$SMPROGRAMS\Kinetic Interface\Kinetic Interface.lnk"
  Delete "$SMPROGRAMS\Kinetic Interface\Uninstall.lnk"
  RMDir "$SMPROGRAMS\Kinetic Interface"
  Delete "$INSTDIR\Kinetic Interface.exe"
  RMDir /r "$INSTDIR\_internal"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\KineticInterface"
SectionEnd

