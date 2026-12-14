# Cronograma · Gases medicinales (Clínica Reina Catalina)

App para PC (monitor vertical u horizontal) que muestra lo que toca hoy, mañana y en la semana
según las hojas de cronograma de Barranquilla y Baranoa, y permite registrar si se hizo, el motivo,
la nueva fecha y subir las evidencias. Dirección: https://geol21.github.io/Cronograma/

## Hojas que usa (cuenta cilindrocrc@gmail.com)
- Barranquilla: Cronograma_mantenimiento_redes_gasesBarranquilla
- Baranoa: Cronograma_mantenimiento_redes_gasesBaranoa

Pestañas: Detalle redes, Detalle inspecciones, Detalle plantas y Mantenimientos correctivos
(encabezados en la fila 6). La app escribe por nombre de encabezado y nunca toca las columnas con fórmula.
Agrega al final las columnas Técnico, Evidencias y Registrado el (en inspecciones también
Fechas realizadas y Días no hechos) y una pestaña oculta «Evidencias (app)».

## Instalar el servidor (una sola vez, desde el PC con la cuenta cilindrocrc@gmail.com)
1. Abre https://script.google.com → **Nuevo proyecto**. Ponle de nombre **Cronograma gases**.
2. Engranaje (Configuración del proyecto) → marca **Mostrar el archivo de manifiesto "appsscript.json"**.
3. En el editor: en `appsscript.json` pega el contenido de `apps-script/appsscript.json`;
   en `Código.gs` borra todo y pega `apps-script/Code.gs`. Guarda.
4. Arriba elige la función **configurar** → **Ejecutar** → autoriza los permisos (hojas y Drive).
5. **Implementar → Nueva implementación → Aplicación web**: Ejecutar como **Yo**, acceso **Cualquier usuario**.
   Copia la dirección que termina en `/exec`.
6. Pega esa dirección en `config.js` (o pásasela a Claude para que la ponga).

Al cambiar el Code.gs después: Implementar → Gestionar implementaciones → lápiz → Versión: Nueva → Implementar
(así la dirección no cambia).

## Para quien edite la app
- Estándar PixelUI con paleta vino de la clínica, pedida por Jorge (skill nueva-pwa). Ícono `calendar_month`.
- Datos del equipo con prefijo `cronograma:` (localStorage), base IndexedDB `cronograma`, caché `cronograma-vN`.
- Cada cambio de archivos sube `VERSION` en `sw.js`.
- Orientación compartida con el portal (`apps:orient`): Automática / Vertical / Horizontal.
- Sin internet: los registros (con fotos) quedan en el equipo y se suben solos al volver la conexión.
