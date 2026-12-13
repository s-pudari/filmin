FROM node:24-bookworm-slim AS ui
WORKDIR /src
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ .
RUN npm run build

FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /src/backend
COPY backend/ .
COPY --from=ui /src/dist /src/frontend/dist
RUN mvn -B package

FROM eclipse-temurin:21-jre
WORKDIR /app
RUN mkdir /app/data && chown 10001:10001 /app/data
COPY --from=build /src/backend/target/filmin-3.0.0.jar app.jar
USER 10001:10001
ENV FILMIN_DEMO=false PORT=8080
VOLUME /app/data
EXPOSE 8080
ENTRYPOINT ["java","-jar","app.jar"]
