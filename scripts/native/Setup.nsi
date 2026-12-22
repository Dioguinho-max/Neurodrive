Unicode true
RequestExecutionLevel user
!include "MUI2.nsh"
!include "x64.nsh"
Name "NeuroDrive Nativo 2.0"
OutFile "${OUT}\Instalar-NeuroDrive-Nativo-2.0-x64.exe"
InstallDir "$LOCALAPPDATA\Programs\NeuroDriveNativo"


VIProductVersion 2.0.0.0
VIAddVersionKey "ProductName" "NeuroDrive"
VIAddVersionKey "FileVersion" "2.0.0"
VIAddVersionKey "FileDescription" "NeuroDrive para Windows"
VIAddVersionKey "LegalCopyright" "NeuroDrive"
SetCompressor /SOLID zlib
!define MUI_ABORTWARNING
!define MUI_ICON "${PAYLOAD}\NeuroDrive.ico"
!define MUI_UNICON "${PAYLOAD}\NeuroDrive.ico"
!define MUI_WELCOMEFINISHPAGE_BITMAP "${ART}\start.bmp"
!define MUI_UNWELCOMEFINISHPAGE_BITMAP "${ART}\start.bmp"
!define MUI_HEADERIMAGE
!define MUI_HEADERIMAGE_RIGHT
!define MUI_HEADERIMAGE_BITMAP "${ART}\header.bmp"
!define MUI_BGCOLOR "09141F"
!define MUI_TEXTCOLOR "F0F7FB"
!define MUI_INSTFILESPAGE_COLORS "97F3CD 102431"
!define MUI_WELCOMEPAGE_TITLE "Prepare-se para a largada"
!define MUI_WELCOMEPAGE_TEXT "NeuroDrive Nativo    /    2.0 experimental$\r$\n$\r$\nEscolha entre sete modos, pinte seu carro e dispute a pista com a IA. Jogue offline, direto no Windows.$\r$\n$\r$\nEsta edição solo não inclui a conta online, a oficina ou a carreira da versão web.$\r$\n$\r$\nRequer OpenGL 3.3 e Windows x64."
!define MUI_FINISHPAGE_TITLE "Seu carro está pronto"
!define MUI_FINISHPAGE_TEXT "Tudo instalado. Use as setas para escolher sua prova e pressione Enter para largar.$\r$\n$\r$\nWASD ou setas   /   Pilotar$\r$\nEspaço   /   Freio de mão$\r$\nF11   /   Tela cheia$\r$\nEsc   /   Pausa"
!define MUI_FINISHPAGE_RUN_TEXT "Abrir NeuroDrive Nativo"
!define MUI_FINISHPAGE_RUN "$INSTDIR\NeuroDrive.exe"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "PortugueseBR"
!define KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\NeuroDriveNativo"
Function .onInit
  ${Unless} ${RunningX64}
    MessageBox MB_OK "Este jogo requer Windows de 64 bits."
    Abort
  ${EndUnless}
FunctionEnd
Section
  SetOutPath "$INSTDIR"
  File /r "${PAYLOAD}\*"
  WriteUninstaller "$INSTDIR\Desinstalar.exe"
  !ifndef TEST
  CreateShortcut "$DESKTOP\NeuroDrive Nativo.lnk" "$INSTDIR\NeuroDrive.exe"
  CreateShortcut "$SMPROGRAMS\NeuroDrive Nativo.lnk" "$INSTDIR\NeuroDrive.exe"
  WriteRegStr HKCU "${KEY}" "DisplayName" "NeuroDrive Nativo"
  WriteRegStr HKCU "${KEY}" "DisplayVersion" "2.0.0"
  WriteRegStr HKCU "${KEY}" "DisplayIcon" "$INSTDIR\NeuroDrive.exe"
  WriteRegStr HKCU "${KEY}" "UninstallString" '"$INSTDIR\Desinstalar.exe"'
  !endif
SectionEnd
Section "Uninstall"
  !ifndef TEST
  Delete "$DESKTOP\NeuroDrive Nativo.lnk"
  Delete "$SMPROGRAMS\NeuroDrive Nativo.lnk"
  DeleteRegKey HKCU "${KEY}"
  !endif
  !include "${MANIFEST}"
  Delete "$INSTDIR\Desinstalar.exe"
  RMDir "$INSTDIR"
SectionEnd
