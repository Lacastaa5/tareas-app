# Genera los iconos de la app (PNG) sin instalar nada, con System.Drawing de Windows.
# Uso:  powershell -ExecutionPolicy Bypass -File .\herramientas\iconos.ps1
# El dibujo ocupa el 60% central para que sirva también como icono "maskable" en Android.

Add-Type -AssemblyName System.Drawing
$destino = Join-Path $PSScriptRoot '..\icons'
New-Item -ItemType Directory -Force $destino | Out-Null

function Nuevo-Icono([int]$lado, [string]$archivo) {
  $bmp = New-Object System.Drawing.Bitmap $lado, $lado
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = 'AntiAlias'
  $g.Clear([System.Drawing.Color]::FromArgb(31, 111, 235))   # #1f6feb

  $grosor = [single]($lado * 0.09)
  $lapiz = New-Object System.Drawing.Pen ([System.Drawing.Color]::White), $grosor
  $lapiz.StartCap = 'Round'; $lapiz.EndCap = 'Round'; $lapiz.LineJoin = 'Round'
  $p = [System.Drawing.PointF[]]@(
    (New-Object System.Drawing.PointF ([single]($lado * 0.30)), ([single]($lado * 0.52))),
    (New-Object System.Drawing.PointF ([single]($lado * 0.44)), ([single]($lado * 0.66))),
    (New-Object System.Drawing.PointF ([single]($lado * 0.70)), ([single]($lado * 0.36)))
  )
  $g.DrawLines($lapiz, $p)

  $bmp.Save((Join-Path $destino $archivo), [System.Drawing.Imaging.ImageFormat]::Png)
  $lapiz.Dispose(); $g.Dispose(); $bmp.Dispose()
  Write-Host "Creado icons\$archivo"
}

Nuevo-Icono 192 'icon-192.png'
Nuevo-Icono 512 'icon-512.png'
Nuevo-Icono 180 'apple-touch-icon.png'
