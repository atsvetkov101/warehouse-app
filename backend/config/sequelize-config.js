module.exports = {
  development: {
    url: process.env.DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/warehouse',
    dialect: 'postgres',
  },
  test: {
    url:
      process.env.DATABASE_URL_TEST || 'postgres://postgres:postgres@localhost:5432/warehouse_test',
    dialect: 'postgres',
  },
  production: {
    url: process.env.DATABASE_URL,
    dialect: 'postgres',
  },
};
