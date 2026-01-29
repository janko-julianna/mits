# Marketable IT Skills Project Repository

## Title of the Project

Dynamic website with server-side rendering

## Skill domain(s)

- Web Technologies

## Task Origin

This project task is based on test projects based on the EuroSkills Gdansk 2023 competition Module B test project submitted by Sebastian Häni (CH). Tasks from these competitions are updated, modularized, and standardized to form the basis of the project task repository within the Erasmus+ "Marketable IT Skills" project.

## Content

- [Project Description](project-description.md)
- [Media Files](tree/main/src//assets)

## About the Project

This repository is part of the **"Marketable IT Skills: Integrating Real-World Challenges into Vocational Education"** project [1-5]. The project is supported by the **Erasmus+ programme** of the European Union. It is coordinated by the **HTTP Foundation** (Hungary) in cooperation with the partner institution **Helsinki Business College OY** (Finland). The primary goal of the project is to support IT vocational education by providing a collection of project tasks and a web application with an evaluation support system. These tasks aim to reflect labor market expectations, simulate real workplace challenges, and support talent management. The project's task collection draws upon competition materials of WorldSkills, EuroSkills and different national and international competition. The web application is being developed as part of the project activities.

## Local setup and seeding (development)

This project includes a small SQLite database used for local development and a seed script that imports the example CSV usage data provided under `assets/handout/service_usages.csv`.

Quick start (recommended):

1. Install dependencies:

```powershell
npm install
```

2. Create the local SQLite dev DB and seed demo data:

```powershell
npm run seed
```

3. Start the dev server (runs on port 8080):

```powershell
npm run dev
```

Demo accounts created by the seed script:

- Username: `demo1` Password: `skills2023d1`
- Username: `demo2` Password: `skills2023d2`

Notes:

- The seed script creates an SQLite database file at `prisma/dev.db`.
- If you prefer to use Prisma migrations and generate a client, set a proper `DATABASE_URL` in your environment and run `npx prisma generate` / `npx prisma migrate dev`. The repository includes a Prisma schema, but the default `.env` in this template may point to a non-SQLite provider.
