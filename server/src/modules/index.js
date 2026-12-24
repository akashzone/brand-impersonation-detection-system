const { placeholderCommunity, placeholderModule } = require('./placeholder');

const NOT_BUILT = 'This check is not available in this version.';

function createModules() {
  return {
    m1: placeholderModule('M1', NOT_BUILT),
    m2: placeholderModule('M2', NOT_BUILT),
    m3: placeholderModule('M3', NOT_BUILT),
    m4: placeholderModule('M4', NOT_BUILT),
    m5: placeholderCommunity(),
  };
}

module.exports = { createModules };
