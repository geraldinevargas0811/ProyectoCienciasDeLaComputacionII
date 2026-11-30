# Estado final del proyecto CC2

**Estado: LISTO PARA ENTREGA.** El frontend compila y sus pruebas pasan; las pruebas del backend también pasan. El servicio responde en 8080 y la API admite solicitudes desde el origen del frontend en 5173. No se encontró un defecto reproducible que requiriera cambios de código en este cierre.

## Verificaciones ejecutadas

- `frontend`: `npm test` — 13 pruebas aprobadas, 0 fallos.
- `frontend`: `npm run build` — compilación de producción correcta (Vite 8.2.1).
- `backend`: `mvn test` — 18 pruebas aprobadas, 0 fallos.
- `git diff --check` — correcto.
- `http://localhost:5173/` — HTTP 200, título de la aplicación correcto.
- Backend en `localhost:8080`: preflight CORS desde `http://localhost:5173` — HTTP 200.
- API real: `POST /api/hash/transform` con `16, 26, 36` — tres claves ubicadas y 22 pasos; `POST /api/hash/search` encontró `36` en la posición 9; `POST /api/hash/delete` marcó la clave eliminada; reconstruir `16, 26` conservó ambas claves.

Las pruebas interactivas documentadas en las sesiones anteriores verificaron inserción, búsqueda, guardado, limpieza, carga y rechazo de archivo incompatible en búsqueda secuencial; guardado y recuperación en búsqueda binaria; crecimiento del hash dinámico; fusión de grafos con aplicación explícita al principal; matriz de incidencia; centro/bicentro; coloreado de vértices e independencia, dominancia y pareamiento.

## Cambios y Git

No se realizaron cambios de código en el cierre. Se creó este documento. El último commit al inicio fue `c4a762a` (`correcciones`), en `main`; el árbol de trabajo estaba limpio. La carpeta de referencia no fue modificada y no se crearon commits adicionales.

## Ejecución local

Requisitos: Node.js y npm para el frontend; Java 21 (versión declarada en `backend/pom.xml`) y Maven para el backend. Ejecutar ambos servicios en terminales separadas desde la carpeta del proyecto:

```powershell
# Terminal 1: frontend
cd .\frontend
npm install
npm run dev -- --host localhost --port 5173
```

```powershell
# Terminal 2: backend
cd .\backend
mvn spring-boot:run
```

Abrir `http://localhost:5173`. La API escucha en `http://localhost:8080`. El backend permite CORS desde `localhost` y `127.0.0.1` en los puertos 5173 y 5174. No usar otro puerto de Vite sin ajustar esa configuración. Para verificar las pruebas, ejecutar `npm test` y `npm run build` en `frontend`, y `mvn test` en `backend`.

## Limitaciones observadas

Al intentar lanzar una segunda instancia de Spring Boot, Maven informó que el puerto 8080 ya estaba ocupado. Se identificó el propietario como `java.exe` ejecutando `target\algorithm-lab-api-0.0.1-SNAPSHOT.jar`; el servicio existente respondió correctamente a los endpoints probados. No se detuvo ese proceso. La automatización de navegador no estuvo disponible para una nueva captura visual en esta sesión; las pruebas interactivas citadas son evidencia de sesiones previas. Esto no impidió comprobar que la página sirve en 5173 ni que CORS y la API funcionan. No se hizo una revisión visual responsive nueva en este cierre.
