// PROTO: client-only, with the layout data the real +layout.server.js provides.
export const ssr = false;
// Emit a page per route, so GitHub Pages serves them directly.
export const prerender = true;

const business = { id: 'demo-business', name: 'Takamaka Beverages', logo: '/comingSoon.jpg', print_format: 'A4' };

export function load() {
	return {
		user: { id: 'demo-user', name: 'Marie Payet', selected_business_id: business.id },
		currentBusinessDetail: business,
		businesses: [{ business_id: business.id, role: 'owner', businesses: { name: business.name, logo: business.logo, settings: { category: 'Distributor' } } }]
	};
}
