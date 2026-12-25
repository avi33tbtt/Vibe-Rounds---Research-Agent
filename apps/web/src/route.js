// "#/study/3/plan" -> { page: 'study', args: ['3', 'plan'] }
export function parseRoute(hash) {
  const [page = '', ...args] = String(hash).replace(/^#\/?/, '').split('/');
  return { page: page || 'studies', args };
}
