# Builds app icons from icons/icon-source.png (1024x1024).
# Keep this file ASCII: PowerShell 5.1 misreads UTF-8 without BOM.
# The wood fills the whole square and the rosette is inside the central 80%,
# so the same picture is safe to use as a maskable icon.
Add-Type -AssemblyName System.Drawing

$icons = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\icons'))
$source = [Drawing.Image]::FromFile((Join-Path $icons 'icon-source.png'))
try {
    foreach ($icon in @('icon-192.png', 192), @('icon-512.png', 512), @('icon-maskable-512.png', 512)) {
        $name, $size = $icon
        $bitmap = New-Object Drawing.Bitmap $size, $size, ([Drawing.Imaging.PixelFormat]::Format24bppRgb)
        $graphics = [Drawing.Graphics]::FromImage($bitmap)
        $graphics.InterpolationMode = 'HighQualityBicubic'
        $graphics.PixelOffsetMode = 'HighQuality'
        # Mirrored edges keep the border from blending with black.
        $attributes = New-Object Drawing.Imaging.ImageAttributes
        $attributes.SetWrapMode('TileFlipXY')
        $area = New-Object Drawing.Rectangle 0, 0, $size, $size
        $graphics.DrawImage($source, $area, 0, 0, $source.Width, $source.Height, 'Pixel', $attributes)
        $bitmap.Save((Join-Path $icons $name), [Drawing.Imaging.ImageFormat]::Png)
        $attributes.Dispose(); $graphics.Dispose(); $bitmap.Dispose()
        Write-Host "$name ${size}x${size}"
    }
} finally {
    $source.Dispose()
}
