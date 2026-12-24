const { createHmac } = require('node:crypto');
const { AppError } = require('../lib/errors');
const { isProtected, normaliseEntity } = require('../modules/m5-community/entities');

const UNIQUE_VIOLATION = 'P2002';

function toEntity({ type, value }) {
  const normalised = normaliseEntity(type, value);
  if (!normalised) {
    throw new AppError(400, 'INVALID_INPUT', `value: is not a valid ${type.toLowerCase()}`);
  }
  return { type, value: normalised };
}

// What visitors can do with the community database.
function createCommunityService({ database, sourceHashSecret }) {
  // The entity is part of the code, so the codes of one visitor can't be
  // compared to see everything that this person reported.
  const hashSource = (address, { type, value }) =>
    createHmac('sha256', sourceHashSecret).update(`${address}\n${type}\n${value}`).digest('hex');

  return {
    async report({ type, value, category, description, evidence }, address) {
      const entity = toEntity({ type, value });
      if (isProtected(entity.type, entity.value)) {
        throw new AppError(
          422,
          'ENTITY_NOT_ALLOWED',
          'This belongs to a real brand or a public service. Report the address or handle that contacted you.',
        );
      }

      const { id: entityId } = await database.communityEntity.upsert({
        where: { type_value: entity },
        create: entity,
        update: {},
      });
      try {
        await database.communityReport.create({
          data: {
            entityId,
            category,
            description,
            evidence,
            sourceHash: hashSource(address, entity),
          },
        });
      } catch (error) {
        if (error.code !== UNIQUE_VIOLATION) throw error;
        throw new AppError(409, 'ALREADY_REPORTED', 'You have already reported this.');
      }
    },

    // Exact search only, so nobody can list everyone who was reported.
    async search(query) {
      const entity = toEntity(query);
      const reports = await database.communityReport.findMany({
        where: { status: 'PUBLISHED', entity },
        select: { category: true, publicSummary: true, publishedAt: true },
        orderBy: { publishedAt: 'desc' },
        take: 50,
      });
      return { ...entity, reports };
    },

    async requestCorrection({ type, value, explanation, contact }) {
      const entity = await database.communityEntity.findFirst({
        where: { ...toEntity({ type, value }), reports: { some: { status: 'PUBLISHED' } } },
      });
      if (!entity) {
        throw new AppError(404, 'RECORD_NOT_FOUND', 'There is no published record about this.');
      }
      await database.correctionRequest.create({
        data: { entityId: entity.id, explanation, contact },
      });
    },
  };
}

module.exports = { createCommunityService };
