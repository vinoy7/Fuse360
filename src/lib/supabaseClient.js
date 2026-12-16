// PROTO MOCK: no Supabase in this prototype. Every query chain resolves to an
// empty result so the real services run without a backend.
const result = { data: [], error: null, count: 0 };
const chain = new Proxy(function () {}, {
	get(_, prop) {
		if (prop === 'then') return (resolve) => resolve(result);
		return chain;
	},
	apply: () => chain
});
export const supabase = chain;
