#define Product "Kinetic Interface"
#define Version "0.1.0"
[Setup]
AppId=KineticInterface.Windows
AppName={#Product}
AppVersion={#Version}
DefaultDirName={localappdata}\Programs\Kinetic Interface
DefaultGroupName={#Product}
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
OutputDir=dist
OutputBaseFilename=Kinetic-Interface-Windows-Setup
SetupIconFile=..\public\kinetic.ico
UninstallDisplayIcon={app}\Kinetic Interface.exe
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
CloseApplications=yes
[Files]
Source: "dist\windows-x64\Kinetic Interface\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs
[Icons]
Name: "{autoprograms}\Kinetic Interface"; Filename: "{app}\Kinetic Interface.exe"
[Run]
Filename: "{app}\Kinetic Interface.exe"; Description: "Launch Kinetic Interface"; Flags: nowait postinstall skipifsilent unchecked

