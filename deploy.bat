@echo off
chcp 65001 >nul
cd /d C:\krc-cctv\chronicle
set "GIT=C:\Program Files\Git\cmd\git.exe"
(
  echo === GIT STATUS ===
  "%GIT%" status --short
  echo === GIT ADD ===
  "%GIT%" add -A
  echo === GIT COMMIT ===
  "%GIT%" commit -m "feat: inspection request button for both roles + client route + requester select"
  echo === GIT PUSH ===
  "%GIT%" push
  echo === DONE ===
) > deploy.log 2>&1
exit /b 0
