// Use DATABASE_URL from environment. For local dev, see .env which sets it to a sqlite file.
const prismaConfig = {
  datasources: {
    db: {
      url: process.env.DATABASE_URL,
    },
  },
};

export default prismaConfig;
