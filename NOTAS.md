# Portal de apps — Clínica Reina Catalina

Página de inicio en https://geol21.github.io/ con enlaces a las apps de la clínica.
No guarda datos ni pide contraseña: cada app pide su propio código de acceso.

## Cómo agregar o quitar una app
Edita la lista `GRUPOS` en `index.html` y pon su ícono en la carpeta `iconos/`.
Si agregas un ícono, súmalo también a `ARCHIVOS` en `sw.js` y sube `VERSION`.

## Cuidado
Este sitio está en la raíz del dominio, donde viven las demás apps.
El service worker solo atiende los archivos del portal; no cambiar eso.

## Verificar ronda (verificar.html)
Página para comprobar el código de verificación de las rondas de Control de cilindros. Solo para el administrador:
pide el código de administrador (CODIGO_ADMIN de Control de cilindros) y lo recuerda en ese equipo (`ver:admin`).
Aparece en el portal en el grupo Administración (13 nov 2026); la protege el código de administrador. Usa la dirección del servidor de `/Control-de-cilindros-/config.js`
y la acción `verificar` de su Apps Script. Lee el QR del reporte con la cámara o desde la imagen (jsQR.js, MIT).
No va en el service worker: necesita internet.

## Estándar visual (16 nov 2026)
Portal y Verificar ronda con el estilo Material 3 "Mornye" (vino #8E4953, fondo #FFF8F7, filas agrupadas, fecha y reloj de Colombia).
Íconos de todas las apps: círculo rosa suave #FFD9DD con ícono Material Symbols Rounded relleno en vino #8E4953
(cilindros propane_tank, ronda fact_check, inventario inventory, material package_2, tanques speed, alarmas notifications_active,
verificar verified_user, portal apps). Los mismos íconos se usan para instalar cada app (icon-192, icon-512 y maskable).

## PixelUI (18 nov 2026)
Portal y Verificar ronda pasan a PixelUI, copia fiel de Mornye (revisado con el revisor PixelUI y aprobado por Jorge):
fondo #FFFBFA y superficies neutras #EEE6E7/#F5EEEF; el rosa #FFCCD4 solo en lo destacado (Control de cilindros).
Logo a la izquierda, ícono de instalar a la derecha (solo si el navegador lo permite), título 34 px y fecha · hora.
Apps por sección (lista GRUPOS) en accesos directos de dos columnas; todo cabe sin bajar en el celular.
Letra Google Sans Flex wght@400..900: texto 560, negritas 660–860. Verificar sin botón de volver: el logo lleva al portal.

## Paleta Marfil y letras +20 (19 dic 2026, pedido por Jorge)
Menos rosado, tirando a blanco: fondo `#FCFAF9`, tarjetas/filas `#F6F2F1`, `#EEE8E7`, barra `#F5F1F0`, resaltado de lo activo `#F1E1E3` (antes `#FFCCD4`), texto sobre él `#4A1F28`, líneas `#D4C9CA`. El vino `#84303F` y los colores de alerta no cambian. Todos los grosores de letra subieron 20 (580/680/780/880). Los íconos de las apps siguen con su círculo rosa (son imágenes).
