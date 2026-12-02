# Integración IOL en Finto

Esta rama (`dev`) agrega la primera versión de la integración con la API de IOL
en modo **solo lectura**. El objetivo es conectar la cuenta, traer posiciones y
mostrarlas dentro de Finto sin duplicar gastos ni movimientos.

## Arquitectura

```text
Finto (navegador)
  │ Firebase Auth + callable functions
  ▼
Cloud Functions (southamerica-east1)
  │ OAuth 2.0 / REST
  ▼
https://api.iolinversiones.com
```

La API de IOL no permite llamadas directas desde el navegador. El preflight
CORS responde `403 Origin not allowed`, por eso todas las llamadas pasan por
Cloud Functions.

## Qué incluye esta primera versión

- `iolConnect`: valida usuario/contraseña contra IOL y guarda el refresh token
  cifrado. La contraseña no se persiste.
- `iolStatus`: devuelve estado, usuario enmascarado y último sync.
- `iolSync`: renueva el access token, consulta posiciones y saldos, y devuelve
  los datos normalizados al cliente.
- `iolDisconnect`: elimina la conexión y las credenciales.
- Merge de posiciones en `savings` con `source: 'iol'` y `externalId`.
- Plataforma `IOL` creada automáticamente.
- Precios actuales de IOL como fallback en el portafolio.

No incluye todavía:

- Importación de movimientos/depósitos.
- Importación de operaciones históricas.
- Envío de órdenes.
- WebSocket de tiempo real.

## Requisitos

- Firebase CLI instalado.
- Proyecto Firebase con plan Blaze para Cloud Functions.
- Cuenta comitente activa en IOL.
- Node.js 20.

## 1. Instalar dependencias

```bash
cd functions
npm install
cd ..
```

## 2. Configurar el secreto de cifrado

El refresh token de IOL se guarda cifrado con AES-256-GCM. La clave vive en
Secret Manager, nunca en el repo.

Generar una clave:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Guardarla en Firebase:

```bash
firebase functions:secrets:set IOL_TOKEN_ENC_KEY
```

Pegar la clave generada cuando la CLI la pida.

## 3. Elegir el proyecto Firebase

Para probar sin tocar producción, lo ideal es un proyecto Firebase aparte
(`finto-dev`). Si se usa el mismo proyecto, las Functions quedan disponibles en
producción aunque `main` no las llame.

```bash
firebase use --add
```

Seleccionar el proyecto de desarrollo y asignarle un alias, por ejemplo `dev`.

## 4. Desplegar Functions y reglas

```bash
firebase deploy --only functions,firestore:rules
```

Las Functions se despliegan en `southamerica-east1`.

## 5. Probar

1. Abrir Finto con la sesión iniciada.
2. Ir a **Portafolio**.
3. Tocar **Conectar IOL**.
4. Ingresar el mismo usuario y contraseña de la app de IOL.
5. Verificar que aparezca “Conectado” y el último sync.
6. Tocar **Sincronizar**.
7. Revisar que las posiciones aparezcan con plataforma `IOL`.

El primer sync no crea transacciones de gasto. Solo carga posiciones.

## Modelo de datos

Metadata legible por el cliente:

```text
users/{uid}/integrations/iol
  status
  usernameMasked
  connectedAt
  lastSyncAt
  lastError
  positionsCount
```

Credenciales privadas:

```text
users/{uid}/private/iol
  refreshToken: { ciphertext, iv, tag }
  updatedAt
```

Las reglas de Firestore bloquean la lectura y escritura del documento privado
desde el cliente. Las Functions lo acceden con el Admin SDK.

## Variables y secretos

| Nombre | Dónde | Uso |
|---|---|---|
| `IOL_TOKEN_ENC_KEY` | Secret Manager | Cifrar/descifrar el refresh token |

No hay usuario ni contraseña de IOL en el repo.

## Limitaciones conocidas

- El access token de IOL dura 15 minutos. Se renueva automáticamente con el
  refresh token.
- El refresh token dura 30 días. Si vence, el usuario tiene que volver a
  conectar la cuenta.
- IOL puede rotar el refresh token; la Function guarda el nuevo si ocurre.
- La API de IOL puede devolver 429. Las Functions reintentan con backoff en
  429, 5xx y errores de red.
- Las posiciones que ya no existen en IOL se eliminan del portafolio en el
  próximo sync. No se registra automáticamente la venta en `closedTrades`.
- Los activos manuales no se tocan. El merge solo modifica elementos con
  `source: 'iol'`.

## Seguridad

- La contraseña de IOL se usa una vez y no se guarda.
- El refresh token se guarda cifrado.
- Las callables requieren Firebase Auth.
- El documento privado no es accesible desde el navegador.
- `cors: true` se usa para permitir preview channels de Firebase Hosting, pero
  las Functions exigen autenticación.
- Opcional para producción: activar Firebase App Check.

## Rollback

Si algo falla:

1. En Finto, usar **Desconectar** para borrar credenciales.
2. En Firebase, desplegar solo la versión anterior de Functions.
3. Si hace falta, borrar los documentos:
   - `users/{uid}/integrations/iol`
   - `users/{uid}/private/iol`
4. Las posiciones importadas tienen `source: 'iol'`; se pueden borrar desde la
   app o con un script de limpieza.

## Próximos pasos sugeridos

- Importar saldos de cuenta como saldo externo de la plataforma IOL.
- Importar depósitos, extracciones, dividendos, rentas y amortizaciones con
  deduplicación por `activity.id`.
- Importar operaciones históricas a `closedTrades`.
- Evaluar órdenes con `POST /broker/orders/estimate` y, recién después,
  `POST /broker/orders` con `X-Idempotency-Key`.
