const { checkSchema, validate } = require('./schema');
const schema = require('./manifest.schema.json');

const validateManifest = (m) => validate(schema, m, 'manifest');

module.exports = { validateManifest, checkSchema };
