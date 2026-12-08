# API local de AulaRaíz

El servidor usa módulos incluidos en Node.js y SQLite integrado. No necesita instalar paquetes npm ni acceder a servicios externos. Requiere Node.js 22.13 o posterior; se verificó con Node.js 24.11.1.

## Ejecución

Desde la raíz del proyecto, junto a `package.json`, ejecutar `npm start` o `node server/index.mjs`. La aplicación se sirve en `http://localhost:4173` y la base de datos se crea en `data/aularaiz.sqlite`. El servidor escucha en todas las interfaces para admitir equipos de la misma red. La instalación PWA en un celular requiere HTTPS con un certificado confiable; la dirección HTTP de la red local no proporciona por sí sola esa condición.

Variables opcionales: `PORT`, `AULARAIZ_DATA_DIR`, `HTTPS_CERT` y `HTTPS_KEY`. Si se proporcionan los dos archivos TLS, el puerto predeterminado es 4174. Para configurar certificados locales con consentimiento explícito usa `npm run https:configurar -- --confiar` y luego `npm run https:iniciar`. No se genera ni confía automáticamente un certificado durante `npm start`.

## Cuentas de demostración

| Rol | Correo | Contraseña |
| --- | --- | --- |
| Estudiante | alumno@aularaiz.local | Alumno2026! |
| Docente | docente@aularaiz.local | Docente2026! |

Estas son las contraseñas iniciales de la semilla. Una instalación publicada debe rotarlas con `npm run demo:rotar` (en un contenedor: `podman exec aularaiz-app node server/rotate-demo.mjs`). El comando asigna una contraseña aleatoria a cada cuenta de demostración, cierra sus sesiones abiertas y guarda las nuevas credenciales en `data/demo-accounts.json` (permisos 600). Los botones **Cuenta alumno** y **Cuenta docente** de la pantalla de ingreso las obtienen de `GET /api/demo-accounts`, así que siguen funcionando sin publicar una nueva versión. Repite el comando cada vez que quieras invalidar las contraseñas anteriores.

Son cuentas para la exposición académica. El nombre de la estudiante es ficticio. El módulo de administración ya está disponible; las cuentas de ejemplo no deben usarse con datos reales. Antes de una implementación institucional se requiere una revisión de seguridad y configuración de HTTPS.

## Contratos

Las rutas protegidas usan `Authorization: Bearer TOKEN`. El inicio de sesión devuelve un token aleatorio con vigencia de 30 días; SQLite conserva únicamente su hash. Las contraseñas se almacenan con una sal aleatoria y scrypt. No se usan cookies ni servicios de identidad externos.

| Método y ruta | Uso |
| --- | --- |
| GET /api/health | Disponibilidad y versión del servidor |
| GET /api/demo-accounts | Credenciales vigentes de las cuentas de demostración para los accesos rápidos (sin autenticación) |
| POST /api/login | Correo y contraseña; devuelve token, usuario y vencimiento |
| POST /api/logout | Revoca la sesión actual |
| GET /api/bootstrap | Cursos, materiales, cuestionarios, intentos y avance del usuario |
| POST /api/materials | Publicar o editar un material; exige docente |
| POST /api/quizzes | Publicar o editar un cuestionario; exige docente |
| POST /api/sync | Confirmar intentos y avances del estudiante |
| GET /api/assets/archivo | Obtener un archivo con autenticación y rangos HTTP |
| GET /api/export | Exportar registros académicos JSON; exige docente |
| POST /api/admin/password | Cambiar contraseña propia; exige administrador |
| GET /api/admin/users | Consultar cuentas; exige administrador |
| POST /api/admin/users | Registrar alumno o docente; exige administrador |
| PATCH /api/admin/users/:id | Editar datos, estado o contraseña; exige administrador |
| PUT /api/admin/users/:id/courses | Asignar cursos al alumno; exige administrador |

Los roles técnicos son `student` y `teacher`. Los errores devuelven JSON con la propiedad `error`. El bootstrap del estudiante omite el índice de respuesta correcta. El docente puede consultar los intentos de todas las cuentas de demostración; cada estudiante recibe únicamente sus intentos.

### Materiales

`POST /api/materials` recibe `courseId`, `title`, `description`, `type` y, según el tipo, `body` o `file`. Para editar se añade `id`; la versión aumenta en cada actualización.

`type` puede ser `article`, `file` o `video`. El cuerpo de un artículo es texto plano de hasta 100 000 caracteres. Un archivo se transmite como `{name, type, data}`, donde `data` es base64 sin el prefijo de una URL de datos. Se admite un máximo de 20 MB por archivo. Los tipos admitidos son PDF, TXT, PNG, JPG, MP4 y WebM. Las cabeceras de MP4 y WebM se comprueban antes de publicar. No se transcodifican videos.

El resultado contiene `id`, `courseId`, `title`, `description`, `type`, `body`, `version`, `assetUrl`, `filename`, `size`, `mimeType` y `updatedAt`. El cliente descarga el archivo con su token y lo conserva como Blob para el acceso sin conexión.

### Cuestionarios

`POST /api/quizzes` recibe `courseId`, `title` y `questions`, además de `id` si es una edición. Cada pregunta contiene `prompt`, `options` y `correctIndex`. Se admiten entre 1 y 30 preguntas y de 2 a 6 opciones por pregunta.

Cada actualización crea una versión inmutable en `quiz_versions`. La versión anterior permanece disponible para calificar respuestas de estudiantes que descargaron ese cuestionario antes de la edición.

### Sincronización

`POST /api/sync` recibe hasta 100 eventos con esta estructura:

```json
{
  "events": [
    {
      "id": "identificador-estable-del-dispositivo",
      "type": "attempt",
      "createdAt": "2026-11-04T20:00:00.000Z",
      "payload": {
        "quizId": "quiz-ciencias",
        "quizVersion": 1,
        "answers": [0, 1, 2]
      }
    }
  ]
}
```

Un evento `progress` usa `payload: {materialId, courseId, completed}`. El servidor es la autoridad para la hora de recepción y la calificación. Las fechas y calificaciones que envíe el cliente no se aceptan como resultados válidos.

Cada evento confirmado se guarda junto con un recibo y un hash de su contenido en una transacción SQLite. Repetir el mismo identificador y contenido devuelve la confirmación anterior con `duplicate: true`; no genera otro intento. Reutilizar un identificador con contenido diferente produce un rechazo 409. Los eventos válidos del lote se confirman aunque otro evento sea rechazado.

La respuesta es `{accepted, rejected, serverTime}`. El cliente debe quitar de su cola únicamente los identificadores incluidos en `accepted`. Un evento rechazado permanece pendiente para revisión o reintento. Un resultado de intento contiene `attemptId`, `quizId`, `quizVersion`, `score`, `total`, `percentage` y `submittedAt`.

El avance de un material se resuelve por orden de recepción en el servidor. No se implementa fusión colaborativa de ediciones simultáneas. La sincronización se ejecuta cuando la aplicación abierta recupera acceso al servidor; recuperar internet sin alcanzar la PC que aloja el servidor no basta.

## Persistencia y respaldo

Tablas: `users`, `sessions`, `courses`, `materials`, `quizzes`, `quiz_versions`, `attempts`, `progress`, `event_receipts`, `account_flags` y `course_enrollments`. La integridad usa claves foráneas y transacciones. SQLite trabaja en modo WAL.

La exportación de registros omite hashes de contraseñas y sesiones; no incluye los archivos binarios. Para un respaldo íntegro, detener el servidor y copiar toda la carpeta `data`, incluidos `uploads` y cualquier archivo SQLite asociado. Conservar el respaldo como información privada.

## Verificación

`npm test` ejecuta pruebas API aisladas en una carpeta temporal. Comprueba acceso por rol, ausencia de claves de corrección en el estudiante, versiones históricas, reintentos idempotentes, rechazo parcial, conservación tras reiniciar SQLite, subida y rangos de archivos, exportación sin claves y restricciones de rutas estáticas. No modifica los datos de trabajo.

Estas pruebas no sustituyen una prueba física en modo avión, una revisión de accesibilidad ni la validación de instalación en cada sistema operativo. La versión actual permite administrar usuarios, restablecer contraseñas y asignar cursos. Aún no incorpora cuotas de almacenamiento por usuario, recuperación autónoma de contraseña ni operación de producción.

## Administración integrada (SQLite)

La gestión de usuarios utiliza la misma base `data/aularaiz.sqlite`. Se agregan dos tablas sin modificar las nueve existentes:

- `account_flags`: habilitación y privilegio de administrador.
- `course_enrollments`: cursos asignados a cada alumno.

Se mantiene el valor `teacher` en `users.role` para la cuenta de administración y `account_flags.is_admin = 1` distingue su privilegio. El servidor devuelve el perfil efectivo `admin` en la API y en la interfaz. Esto permite ampliar la base existente sin reconstruir ni borrar la tabla original de usuarios.

Al instalar esta versión por primera vez, los estudiantes que ya existían conservan el acceso a los cursos actuales. Los nuevos alumnos comienzan sin cursos hasta que el administrador los habilite. Los docentes conservan el acceso al catálogo general para publicar materiales.

### Configurar administrador

Ejecuta `npm run admin:init` en la carpeta raíz; solicita nombre, correo y contraseña. También acepta `AULARAIZ_ADMIN_NAME`, `AULARAIZ_ADMIN_EMAIL` y `AULARAIZ_ADMIN_PASSWORD` como variables de entorno para instalaciones automatizadas. No hay contraseñas administrativas predeterminadas.

### API (solo perfil admin)

| Método | Ruta | Descripción |
| --- | --- | --- |
| `GET` | `/api/admin/users` | Listar alumnos, docentes, estados y cursos asignados |
| `POST` | `/api/admin/users` | Crear estudiante o docente con contraseña |
| `PATCH` | `/api/admin/users/:id` | Editar nombre, correo, rol, contraseña y habilitación |
| `PUT` | `/api/admin/users/:id/courses` | Establecer los cursos del alumno |

El servidor comprueba los permisos en cada solicitud: ocultar opciones en la interfaz no reemplaza la autorización. Deshabilitar un usuario revoca sus sesiones, pero conserva sus datos académicos. Las contraseñas nuevas se almacenan con scrypt y sal aleatoria. Una cuenta docente o estudiante no puede administrar otras cuentas.

Para ver las cuentas en DB Browser for SQLite, usa:

```sql
SELECT u.name, u.email,
       CASE WHEN COALESCE(f.is_admin,0)=1 THEN 'Administrador'
            WHEN u.role='teacher' THEN 'Docente' ELSE 'Alumno' END AS perfil,
       CASE WHEN COALESCE(f.enabled,1)=1 THEN 'Habilitado' ELSE 'Deshabilitado' END AS acceso
FROM users u
LEFT JOIN account_flags f ON f.user_id=u.id
ORDER BY perfil, u.name;
```

### Contraseñas y cambios desde DB Browser

La interfaz administrativa incluye dos acciones independientes:

- **Cambiar mi contraseña**: requiere la contraseña actual del administrador y registra una nueva en `users.password_hash`; revoca sus sesiones.
- **Restablecer contraseña**: un administrador autenticado establece una clave nueva para un alumno o docente mediante `PATCH /api/admin/users/:id` con `{ "password": "..." }`. El servidor revoca las sesiones del usuario; conserva todos sus cursos, avances y calificaciones.

**Nuevo endpoint:** `POST /api/admin/password`, exclusivo para administradores. Recibe `{ "currentPassword": "...", "newPassword": "..." }`. La clave nueva debe tener entre 10 y 200 caracteres y ser diferente a la anterior. Las contraseñas se almacenan con scrypt y sal aleatoria, nunca directamente.

DB Browser for SQLite puede editar datos de la misma base `data/aularaiz.sqlite` y los cambios confirmados se reflejan al pulsar **Actualizar** en el panel. Para editar externamente, detén `npm start` y respalda `data`. No escribas contraseñas sin procesar en `users.password_hash`; utiliza el panel para mantener la autenticación compatible.
