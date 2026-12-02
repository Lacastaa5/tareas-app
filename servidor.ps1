# Servidor local mínimo para probar la app en el PC (solo localhost).
# Uso:  powershell -ExecutionPolicy Bypass -File .\servidor.ps1
# Luego abre http://localhost:8080  ·  Ctrl+C para parar.

$puerto = 8080
$raiz = $PSScriptRoot
$tipos = @{
  '.html' = 'text/html; charset=utf-8'; '.css' = 'text/css; charset=utf-8'
  '.js' = 'text/javascript; charset=utf-8'; '.json' = 'application/json; charset=utf-8'
  '.webmanifest' = 'application/manifest+json'; '.png' = 'image/png'; '.svg' = 'image/svg+xml'
}

$http = New-Object System.Net.HttpListener
$http.Prefixes.Add("http://localhost:$puerto/")
$http.Start()
Write-Host "Sirviendo $raiz en http://localhost:$puerto/"

try {
  while ($http.IsListening) {
    $ctx = $http.GetContext()
    $res = $ctx.Response
    try {
      $ruta = [Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath).TrimStart('/')
      if ($ruta -eq '') { $ruta = 'index.html' }
      $archivo = [IO.Path]::GetFullPath((Join-Path $raiz $ruta))
      if ($archivo.StartsWith($raiz) -and (Test-Path $archivo -PathType Leaf)) {
        $ext = [IO.Path]::GetExtension($archivo).ToLower()
        $res.ContentType = if ($tipos[$ext]) { $tipos[$ext] } else { 'application/octet-stream' }
        $res.Headers['Cache-Control'] = 'no-store'
        $bytes = [IO.File]::ReadAllBytes($archivo)
        $res.ContentLength64 = $bytes.Length
        if ($ctx.Request.HttpMethod -ne 'HEAD') { $res.OutputStream.Write($bytes, 0, $bytes.Length) }
      } else {
        $res.StatusCode = 404
      }
    } catch {
      Write-Host "Error en $($ctx.Request.Url): $_"
    } finally {
      $res.Close()
    }
  }
} finally {
  $http.Stop()
}
