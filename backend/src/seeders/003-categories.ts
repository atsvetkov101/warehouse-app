import { QueryInterface } from 'sequelize';

type CategorySeed = {
  readonly id: string;
  readonly name: string;
  readonly description: string;
};

const CATEGORY_SEEDS: readonly CategorySeed[] = [
  {
    id: 'e0000000-0000-4000-8000-000000000001',
    name: 'Крепёж',
    description: 'Винты, гайки, болты, шайбы',
  },
  {
    id: 'e0000000-0000-4000-8000-000000000002',
    name: 'Электроинструмент',
    description: 'Дрели, шуруповёрты, станки',
  },
  {
    id: 'e0000000-0000-4000-8000-000000000003',
    name: 'Расходники',
    description: 'Изолента, сверла, диски, проволока',
  },
  {
    id: 'e0000000-0000-4000-8000-000000000004',
    name: 'Измерительные',
    description: 'Линейки, рулетки, штангенциркули',
  },
  {
    id: 'e0000000-0000-4000-8000-000000000005',
    name: 'Безопасность',
    description: 'Каски, перчатки, очки, респираторы',
  },
  {
    id: 'e0000000-0000-4000-8000-000000000006',
    name: 'Прочее',
    description: 'Прочие складские позиции',
  },
];

export async function up(queryInterface: QueryInterface): Promise<void> {
  const { sequelize } = queryInterface;
  for (const seed of CATEGORY_SEEDS) {
    await sequelize.query(
      `INSERT INTO "categories" ("id", "name", "description")
       VALUES (:id, :name, :description)
       ON CONFLICT ("name") DO UPDATE
         SET "description" = EXCLUDED."description"`,
      { replacements: { id: seed.id, name: seed.name, description: seed.description } },
    );
  }
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.sequelize.query(
    `DELETE FROM "categories" WHERE "name" IN ('Крепёж', 'Электроинструмент', 'Расходники', 'Измерительные', 'Безопасность', 'Прочее')`,
  );
}
