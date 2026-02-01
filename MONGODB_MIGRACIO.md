# MongoDB Migráció Útmutató

## Áttekintés

Ez az útmutató lépésről-lépésre leírja, hogyan kell az SQLite adatbázist MongoDB-re migrálni a projektben.

## Előfeltételek

- MongoDB szerver fut lokálisan vagy felhőben (MongoDB Atlas)
- Node.js és npm telepítve van

## 1. lépés: MongoDB telepítése/beállítása

### Opció A: MongoDB Atlas (Felhő - Ajánlott)

1. Menj a https://www.mongodb.com/cloud/atlas címre
2. Regisztrálj vagy jelentkezz be
3. Hozz létre egy **Free Cluster**-t
4. Várj 1-2 percet, amíg a cluster létrejön
5. Kattints **Connect** -> **Connect your application**
6. Másold ki a connection string-et (pl. `mongodb+srv://username:password@cluster0.xxxxx.mongodb.net/myDatabase`)

### Opció B: Lokális MongoDB

1. Telepítsd a MongoDB Community Edition-t: https://www.mongodb.com/try/download/community
2. Indítsd el a MongoDB szervert:
   ```bash
   mongod --dbpath=C:\data\db
   ```
3. Connection string: `mongodb://localhost:27017/mits`

## 2. lépés: Prisma schema módosítása MongoDB-hez

**Fájl:** `prisma/schema.prisma`

### A. Datasource módosítása

**RÉGI (SQLite):**
```prisma
datasource db {
  provider = "sqlite"
  url      = env("DATABASE_URL")
}
```

**ÚJ (MongoDB):**
```prisma
datasource db {
  provider = "mongodb"
  url      = env("DATABASE_URL")
}
```

### B. Model-ek átírása MongoDB formátumra

MongoDB Prisma sémában néhány különbség van:

1. **@id mezők** -> MongoDB `@id @default(auto()) @map("_id") @db.ObjectId` formátum
2. **@autoincrement()** -> nem támogatott, ObjectId-t használ
3. **@unique** -> `@@unique` vagy `@@index` marad
4. **Decimal** típus -> `Float` vagy `String` (MongoDB nincs Decimal)

**Teljes új schema.prisma:**

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "mongodb"
  url      = env("DATABASE_URL")
}

model User {
  id           String      @id @default(auto()) @map("_id") @db.ObjectId
  username     String      @unique
  passwordHash String
  createdAt    DateTime    @default(now())
  workspaces   Workspace[]
}

model Workspace {
  id           String         @id @default(auto()) @map("_id") @db.ObjectId
  title        String
  description  String?
  userId       String         @db.ObjectId
  user         User           @relation(fields: [userId], references: [id])
  apiTokens    ApiToken[]
  usages       Usage[]
  billingQuota BillingQuota?

  @@unique([userId, title])
}

model ApiToken {
  id          String    @id @default(auto()) @map("_id") @db.ObjectId
  name        String
  tokenHash   String
  createdAt   DateTime  @default(now())
  revokedAt   DateTime?
  workspaceId String    @db.ObjectId
  workspace   Workspace @relation(fields: [workspaceId], references: [id])
  usages      Usage[]
}

model Service {
  id        String  @id @default(auto()) @map("_id") @db.ObjectId
  name      String  @unique
  costPerMs Float   // Decimal -> Float MongoDB-ben
  usages    Usage[]
}

model Usage {
  id          String    @id @default(auto()) @map("_id") @db.ObjectId
  apiTokenId  String    @db.ObjectId
  serviceId   String    @db.ObjectId
  workspaceId String    @db.ObjectId
  durationMs  Int
  startedAt   DateTime
  apiToken    ApiToken  @relation(fields: [apiTokenId], references: [id])
  service     Service   @relation(fields: [serviceId], references: [id])
  workspace   Workspace @relation(fields: [workspaceId], references: [id])
}

model BillingQuota {
  id           String    @id @default(auto()) @map("_id") @db.ObjectId
  workspaceId  String    @unique @db.ObjectId
  limitDollars Float     // Decimal -> Float MongoDB-ben
  workspace    Workspace @relation(fields: [workspaceId], references: [id])
}
```

## 3. lépés: .env fájl frissítése

**Fájl:** `.env`

### MongoDB Atlas esetén:
```env
DATABASE_URL="mongodb+srv://username:password@cluster0.xxxxx.mongodb.net/mits?retryWrites=true&w=majority"
JWT_SECRET="dev_secret_change_me"
```

### Lokális MongoDB esetén:
```env
DATABASE_URL="mongodb://localhost:27017/mits"
JWT_SECRET="dev_secret_change_me"
```

**FONTOS:** Cseréld le:
- `username` - MongoDB felhasználónév
- `password` - MongoDB jelszó
- `cluster0.xxxxx.mongodb.net` - A te cluster címed
- `mits` - Adatbázis neve

## 4. lépés: Prisma Client újragenerálása

```bash
# Töröld a régi generált client-et
Remove-Item -Recurse -Force .\node_modules\.prisma -ErrorAction SilentlyContinue
Remove-Item -Recurse -Force .\node_modules\@prisma\client -ErrorAction SilentlyContinue

# Telepítsd újra a Prisma Client-et
npm install @prisma/client

# Generáld újra a Prisma Client-et
npx prisma generate
```

## 5. lépés: Kód módosítások

### A. Better-sqlite3 törlése

MongoDB esetén nem kell a `better-sqlite3` könyvtár. Helyette a Prisma Client-et használjuk.

**1. Távolítsd el a package-ből:**
```bash
npm uninstall better-sqlite3
```

**2. Módosítsd a kódot:**

**RÉGI (SQLite direct query):**
```typescript
import Database from "better-sqlite3";

const db = new Database(dbPath, { readonly: true });
const rows = db.prepare("SELECT * FROM Workspace WHERE userId = ?").all(userId);
db.close();
```

**ÚJ (Prisma Client):**
```typescript
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const rows = await prisma.workspace.findMany({
  where: { userId: userId }
});
```

### B. Fájlok módosítása

Módosítandó fájlok:
- `app/page.tsx` (Dashboard)
- `app/workspaces/page.tsx`
- `app/workspaces/[id]/page.tsx`
- `app/api/workspaces/route.ts`
- `app/api/workspaces/[id]/route.ts`
- `app/api/workspaces/[id]/quota/route.ts`
- `app/api/workspaces/[id]/tokens/route.ts`
- `app/api/workspaces/[id]/tokens/[tokenId]/route.ts`
- `lib/auth.ts`
- `lib/quota.ts`

**Példa átalakítás** (`app/workspaces/page.tsx`):

**RÉGI:**
```typescript
import Database from "better-sqlite3";

const dbPath = process.env.DATABASE_URL
  ? process.env.DATABASE_URL.replace("file:", "")
  : "./prisma/dev.db";
const db = new Database(dbPath, { readonly: true });
const rows = db
  .prepare("SELECT id, title, description FROM Workspace WHERE userId = ?")
  .all(user.id) as Workspace[];
db.close();
```

**ÚJ:**
```typescript
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const rows = await prisma.workspace.findMany({
  where: { userId: user.id },
  select: { id: true, title: true, description: true }
});
```

## 6. lépés: Adatok migrálása (Opcionális)

Ha van meglévő SQLite adatod és át szeretnéd vinni MongoDB-be:

### A. Export SQLite-ból

Használd a meglévő `scripts/export_db_to_json.js` scriptet, vagy készíts egyszerű export-ot:

```javascript
// scripts/export_sqlite_to_json.js
const Database = require("better-sqlite3");
const fs = require("fs");

const db = new Database("./prisma/dev.db", { readonly: true });

const data = {
  users: db.prepare("SELECT * FROM User").all(),
  workspaces: db.prepare("SELECT * FROM Workspace").all(),
  apiTokens: db.prepare("SELECT * FROM ApiToken").all(),
  services: db.prepare("SELECT * FROM Service").all(),
  usages: db.prepare("SELECT * FROM Usage").all(),
  billingQuotas: db.prepare("SELECT * FROM BillingQuota").all(),
};

fs.writeFileSync("./sqlite_export.json", JSON.stringify(data, null, 2));
console.log("Export complete!");
db.close();
```

### B. Import MongoDB-be

```javascript
// scripts/import_to_mongodb.js
const { PrismaClient } = require("@prisma/client");
const fs = require("fs");

const prisma = new PrismaClient();

async function importData() {
  const data = JSON.parse(fs.readFileSync("./sqlite_export.json", "utf8"));

  // Töröld a régi adatokat (ha van)
  await prisma.usage.deleteMany();
  await prisma.billingQuota.deleteMany();
  await prisma.apiToken.deleteMany();
  await prisma.service.deleteMany();
  await prisma.workspace.deleteMany();
  await prisma.user.deleteMany();

  // User import - ID mapping kell!
  const userIdMap = {};
  for (const u of data.users) {
    const created = await prisma.user.create({
      data: {
        username: u.username,
        passwordHash: u.passwordHash,
        createdAt: new Date(u.createdAt),
      },
    });
    userIdMap[u.id] = created.id; // SQLite ID -> MongoDB ObjectId
  }

  // Workspace import
  const workspaceIdMap = {};
  for (const w of data.workspaces) {
    const created = await prisma.workspace.create({
      data: {
        title: w.title,
        description: w.description,
        userId: userIdMap[w.userId],
      },
    });
    workspaceIdMap[w.id] = created.id;
  }

  // ApiToken import
  const tokenIdMap = {};
  for (const t of data.apiTokens) {
    const created = await prisma.apiToken.create({
      data: {
        name: t.name,
        tokenHash: t.tokenHash,
        createdAt: new Date(t.createdAt),
        revokedAt: t.revokedAt ? new Date(t.revokedAt) : null,
        workspaceId: workspaceIdMap[t.workspaceId],
      },
    });
    tokenIdMap[t.id] = created.id;
  }

  // Service import
  const serviceIdMap = {};
  for (const s of data.services) {
    const created = await prisma.service.create({
      data: {
        name: s.name,
        costPerMs: parseFloat(s.costPerMs),
      },
    });
    serviceIdMap[s.id] = created.id;
  }

  // Usage import
  for (const usage of data.usages) {
    await prisma.usage.create({
      data: {
        durationMs: usage.durationMs,
        startedAt: new Date(usage.startedAt),
        apiTokenId: tokenIdMap[usage.apiTokenId],
        serviceId: serviceIdMap[usage.serviceId],
        workspaceId: workspaceIdMap[usage.workspaceId],
      },
    });
  }

  // BillingQuota import
  for (const q of data.billingQuotas) {
    await prisma.billingQuota.create({
      data: {
        limitDollars: parseFloat(q.limitDollars),
        workspaceId: workspaceIdMap[q.workspaceId],
      },
    });
  }

  console.log("Import complete!");
}

importData()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
```

Futtatás:
```bash
node scripts/export_sqlite_to_json.js
node scripts/import_to_mongodb.js
```

## 7. lépés: Seed script frissítése MongoDB-hez

**Fájl:** `scripts/seed_mongodb.js` (új fájl)

```javascript
const { PrismaClient } = require("@prisma/client");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const prisma = new PrismaClient();
const csvPath = path.join(__dirname, "..", "assets", "handout", "service_usages.csv");

function parseCsvLine(line) {
  if (!line) return null;
  const trimmed = line.trim();
  if (!trimmed) return null;
  return trimmed.substring(1, trimmed.length - 1).split('","');
}

async function seed() {
  // Create demo users
  const user1 = await prisma.user.upsert({
    where: { username: "demo1" },
    update: {},
    create: {
      username: "demo1",
      passwordHash: bcrypt.hashSync("skills2023d1", 10),
      createdAt: new Date(),
    },
  });

  const user2 = await prisma.user.upsert({
    where: { username: "demo2" },
    update: {},
    create: {
      username: "demo2",
      passwordHash: bcrypt.hashSync("skills2023d2", 10),
      createdAt: new Date(),
    },
  });

  console.log("Users created:", user1.username, user2.username);

  // Import CSV if exists
  if (!fs.existsSync(csvPath)) {
    console.log("CSV not found, skipping data import");
    return;
  }

  const raw = fs.readFileSync(csvPath, "utf8");
  const lines = raw.split(/\r?\n/).filter(Boolean);
  const rows = lines.slice(1); // Skip header

  const userMap = {
    demo1: user1.id,
    demo2: user2.id,
  };

  for (const line of rows) {
    const cols = parseCsvLine(line);
    if (!cols || cols.length < 7) continue;

    const [
      username,
      workspace_title,
      api_token_name,
      usage_duration_in_ms,
      usage_started_at,
      service_name,
      service_cost_per_ms,
    ] = cols;

    if (!userMap[username]) continue;

    // Find or create workspace
    let workspace = await prisma.workspace.findFirst({
      where: { userId: userMap[username], title: workspace_title },
    });
    if (!workspace) {
      workspace = await prisma.workspace.create({
        data: {
          title: workspace_title,
          description: "",
          userId: userMap[username],
        },
      });
    }

    // Find or create API token
    let apiToken = await prisma.apiToken.findFirst({
      where: { workspaceId: workspace.id, name: api_token_name },
    });
    if (!apiToken) {
      const rawToken = crypto.randomBytes(32).toString("hex");
      apiToken = await prisma.apiToken.create({
        data: {
          name: api_token_name,
          tokenHash: bcrypt.hashSync(rawToken, 10),
          createdAt: new Date(),
          workspaceId: workspace.id,
        },
      });
    }

    // Find or create service
    let service = await prisma.service.findUnique({
      where: { name: service_name },
    });
    if (!service) {
      service = await prisma.service.create({
        data: {
          name: service_name,
          costPerMs: parseFloat(service_cost_per_ms),
        },
      });
    }

    // Create usage
    await prisma.usage.create({
      data: {
        durationMs: parseInt(usage_duration_in_ms, 10) || 0,
        startedAt: new Date(usage_started_at.replace(" ", "T")),
        apiTokenId: apiToken.id,
        serviceId: service.id,
        workspaceId: workspace.id,
      },
    });
  }

  console.log("Seed complete!");
}

seed()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
```

## 8. lépés: Tesztelés

```bash
# 1. Generáld újra a Prisma Client-et
npx prisma generate

# 2. Futtasd a seed scriptet
node scripts/seed_mongodb.js

# 3. Ellenőrizd az adatokat
npx prisma studio

# 4. Indítsd el az alkalmazást
npm run dev
```

## 9. lépés: Prisma Migrate vs Push

**FONTOS:** MongoDB esetén a `prisma migrate` NEM működik!

Használd helyette:
```bash
npx prisma db push
```

Ez szinkronizálja a schema-t az adatbázissal migrációk nélkül.

## Összefoglalás

### Főbb különbségek SQLite vs MongoDB:

| SQLite | MongoDB |
|--------|---------|
| `@id @default(autoincrement())` | `@id @default(auto()) @map("_id") @db.ObjectId` |
| `Int` ID-k | `String` (@db.ObjectId) |
| `Decimal` típus | `Float` típus |
| `prisma migrate dev` | `prisma db push` |
| `better-sqlite3` library | `@prisma/client` only |
| SQL query-k | Prisma ORM query-k |

### Előnyök:

✅ Skálázhatóság  
✅ Felhő integráció (MongoDB Atlas)  
✅ JSON dokumentumok (flexibilis schema)  
✅ Replikáció és backup  

### Hátrányok:

❌ Komplexebb setup  
❌ Nincs natív migrációs rendszer  
❌ Decimal support hiánya (Float használata)  
❌ Több memória/erőforrás igény  

## Troubleshooting

### Hiba: "Cannot find module '@prisma/client'"
```bash
npm install @prisma/client
npx prisma generate
```

### Hiba: "Authentication failed"
- Ellenőrizd a MongoDB connection string-et
- Ellenőrizd a felhasználónevet és jelszót
- MongoDB Atlas esetén add hozzá az IP címed a whitelist-hez

### Hiba: "No protocol specified in the connection string"
- Győződj meg róla, hogy a connection string `mongodb://` vagy `mongodb+srv://` előtaggal kezdődik

### Lassú query-k
- Adj hozzá indexeket a sémához:
```prisma
model Workspace {
  // ...
  @@index([userId])
}
```

## Következő lépések

1. ✅ Teszteld az összes funkciót (login, workspace CRUD, token kezelés, billing)
2. ✅ Hozz létre backup stratégiát
3. ✅ Állíts be monitoring-ot (MongoDB Atlas Monitoring)
4. ✅ Optimalizáld az indexeket production-hoz
