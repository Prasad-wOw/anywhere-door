!macro RegisterRRDocIcon EXT LABEL
  ; Dedicated Reading Room ProgId (always quoted so spaces in install path work)
  WriteRegStr SHCTX "Software\Classes\ReadingRoom.${EXT}" "" "${LABEL}"
  WriteRegStr SHCTX "Software\Classes\ReadingRoom.${EXT}\DefaultIcon" "" '"$INSTDIR\icons\filetypes\${EXT}.ico",0'
  WriteRegStr SHCTX "Software\Classes\ReadingRoom.${EXT}\shell\open\command" "" '"$INSTDIR\${MAINBINARYNAME}.exe" "%1"'

  ; Also update common Tauri v2 NSIS ProgId naming patterns so Explorer uses the per-format icon
  WriteRegStr SHCTX "Software\Classes\${PRODUCTNAME}.${EXT}\DefaultIcon" "" '"$INSTDIR\icons\filetypes\${EXT}.ico",0'
  WriteRegStr SHCTX "Software\Classes\${MAINBINARYNAME}.${EXT}\DefaultIcon" "" '"$INSTDIR\icons\filetypes\${EXT}.ico",0'
  WriteRegStr SHCTX "Software\Classes\Reading Room.${EXT}\DefaultIcon" "" '"$INSTDIR\icons\filetypes\${EXT}.ico",0'
  WriteRegStr SHCTX "Software\Classes\ReadingRoom.FileAssociation.${EXT}\DefaultIcon" "" '"$INSTDIR\icons\filetypes\${EXT}.ico",0'
  WriteRegStr SHCTX "Software\Classes\com.anywheredoor.readingroom.${EXT}\DefaultIcon" "" '"$INSTDIR\icons\filetypes\${EXT}.ico",0'

  ; Register under OpenWithProgids (never overwrites another app's default)
  WriteRegStr SHCTX "Software\Classes\.${EXT}\OpenWithProgids" "ReadingRoom.${EXT}" ""
!macroend

!macro NSIS_HOOK_POSTINSTALL
  !insertmacro RegisterRRDocIcon "pdf"  "PDF Document"
  !insertmacro RegisterRRDocIcon "epub" "EPUB Book"
  !insertmacro RegisterRRDocIcon "docx" "Word Document"
  !insertmacro RegisterRRDocIcon "pptx" "PowerPoint Presentation"

  ; Refresh Windows Explorer icon cache immediately
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
!macroend
