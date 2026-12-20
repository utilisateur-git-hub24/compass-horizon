; Installateur de Compass Horizon pour Windows (Inno Setup). Installation pour l'utilisateur courant, sans droits administrateur.
#define Version "2.1.0"
[Setup]
AppId={{6C2F4E1B-8A47-4D3B-9B1E-0C5A7E2D9F31}
AppName=Compass Horizon
AppVersion={#Version}
AppPublisher=Compass Horizon
AppCopyright=© 2026 Compass Horizon. Tous droits réservés.
DefaultDirName={localappdata}\Programs\Compass Horizon
DisableProgramGroupPage=yes
DisableDirPage=yes
PrivilegesRequired=lowest
OutputDir=sortie
OutputBaseFilename=Compass-Horizon-Installation
SetupIconFile=compass.ico
UninstallDisplayIcon={app}\CompassHorizon.exe
UninstallDisplayName=Compass Horizon
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
ShowLanguageDialog=no

[Languages]
Name: "fr"; MessagesFile: "compiler:Languages\French.isl"

[Tasks]
Name: "bureau"; Description: "Créer un raccourci sur le Bureau"; GroupDescription: "Raccourcis :"

[Files]
Source: "publie\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs

[Icons]
Name: "{userprograms}\Compass Horizon"; Filename: "{app}\CompassHorizon.exe"
Name: "{userdesktop}\Compass Horizon"; Filename: "{app}\CompassHorizon.exe"; Tasks: bureau

[Run]
Filename: "{app}\CompassHorizon.exe"; Description: "Lancer Compass Horizon"; Flags: nowait postinstall skipifsilent
