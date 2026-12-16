# Conversor Word → PDF para los contratos de GoBills.
# Gotenberg (LibreOffice) + las letras de las plantillas (Rubik, Play), para que
# el PDF salga con texto real e igual al Word. Times New Roman la reemplaza
# Liberation Serif, que ya viene en la imagen y mide igual.
FROM gotenberg/gotenberg:8

USER root
COPY fonts/*.ttf /usr/local/share/fonts/gocab/
RUN fc-cache -f
USER gotenberg

# Autenticación básica: definir GOTENBERG_API_BASIC_AUTH_USERNAME y
# GOTENBERG_API_BASIC_AUTH_PASSWORD en el servicio, y las mismas como
# GOTENBERG_USUARIO / GOTENBERG_CLAVE en Vercel.
CMD ["gotenberg", "--api-enable-basic-auth", "--api-port-from-env=PORT", "--chromium-auto-start=false"]
