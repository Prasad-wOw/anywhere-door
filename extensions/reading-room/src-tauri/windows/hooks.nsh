!macro RegisterRRDocIcon EXT PROGID
  ; Exact ProgId that Tauri v2 NSIS creates from fileAssociations[].name
  WriteRegStr SHCTX "Software\Classes\${PROGID}" "" "${PROGID}"
  WriteRegStr SHCTX "Software\Classes\${PROGID}\DefaultIcon" "" '"$INSTDIR\icons\filetypes\${EXT}.ico",0'
  WriteRegStr SHCTX "Software\Classes\${PROGID}\shell\open\command" "" '"$INSTDIR\${MAINBINARYNAME}.exe" "%1"'

  ; Also keep dedicated ReadingRoom.<ext> ProgId pointing to the per-format icon
  WriteRegStr SHCTX "Software\Classes\ReadingRoom.${EXT}" "" "${PROGID}"
  WriteRegStr SHCTX "Software\Classes\ReadingRoom.${EXT}\DefaultIcon" "" '"$INSTDIR\icons\filetypes\${EXT}.ico",0'
  WriteRegStr SHCTX "Software\Classes\ReadingRoom.${EXT}\shell\open\command" "" '"$INSTDIR\${MAINBINARYNAME}.exe" "%1"'

  WriteRegStr SHCTX "Software\Classes\.${EXT}\OpenWithProgids" "ReadingRoom.${EXT}" ""
  WriteRegStr SHCTX "Software\Classes\.${EXT}\OpenWithProgids" "${PROGID}" ""
!macroend

!macro NSIS_HOOK_POSTINSTALL
  !insertmacro RegisterRRDocIcon "pdf"  "PDF Document"
  !insertmacro RegisterRRDocIcon "epub" "EPUB Book"
  !insertmacro RegisterRRDocIcon "docx" "Word Document"
  !insertmacro RegisterRRDocIcon "pptx" "PowerPoint Presentation"

  ; Refresh Windows Explorer icon cache immediately
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
!macroend
