# Conversor PDF de contratos (Gotenberg)

GoBills llena la plantilla Word del contrato y este servicio la convierte a PDF
con LibreOffice. Vercel no puede correr LibreOffice, por eso va aparte.

## Desplegar (Google Cloud Run, Railway o Render)

1. Crear un servicio desde esta carpeta (`infra/gotenberg`, usa el `Dockerfile`).
2. Variables del servicio:
   - `GOTENBERG_API_BASIC_AUTH_USERNAME` = un usuario
   - `GOTENBERG_API_BASIC_AUTH_PASSWORD` = una clave larga
   - `PORT` lo pone la plataforma (si no, 3000).
3. Memoria: 1 GB. Puede apagarse cuando no se usa (la primera conversión tarda unos segundos más).
4. En Vercel (proyecto de GoBills) agregar:
   - `GOTENBERG_URL` = la URL pública del servicio
   - `GOTENBERG_USUARIO` y `GOTENBERG_CLAVE` = los mismos de arriba

Sin `GOTENBERG_URL` la sección Contratos funciona igual, pero solo entrega Word.

## Probar en este PC (con Docker)

    docker build -t gocab-pdf infra/gotenberg
    docker run --rm -p 3000:3000 -e GOTENBERG_API_BASIC_AUTH_USERNAME=u -e GOTENBERG_API_BASIC_AUTH_PASSWORD=p gocab-pdf

Las letras Rubik y Play son de Google Fonts (licencia SIL Open Font License).
