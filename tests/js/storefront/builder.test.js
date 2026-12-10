import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import Builder from '../../../src/storefront/Builder';
import { addBoxToCart } from '../../../src/storefront/api';

jest.mock( '../../../src/storefront/api', () => ( {
	addBoxToCart: jest.fn(),
} ) );

const product = ( id, name ) => ( {
	id,
	product_id: id,
	variation_id: 0,
	name,
	meta: '',
	price: 500,
	compare_at: 0,
	stock: null,
	image: null,
	categories: [],
	badge: null,
} );

const payload = () => ( {
	id: 5,
	title: 'Holiday box',
	status: 'active',
	preview: false,
	config: {
		type: 'tiered',
		box: {
			capacity: 3,
			min_items: 2,
			allow_duplicates: true,
			max_per_product: 3,
			hide_sold_out: false,
		},
		tiers: [ { qty: 2, discount_type: 'percent', value: 10 } ],
		sizes: [],
		bundle: { qty: 3, price: 0 },
		extras: { gift_message: false, gift_wrap: { enabled: false, fee: 0 } },
		design: {
			headline: '',
			intro: '',
			sticker: '',
			show_stickers: true,
			show_ladder: true,
			theme: 'light',
			cta_label: '',
		},
		caps: {},
		schedule: { end: null, countdown_days: 0 },
	},
	view: { layout: 'panel', columns: 3, showHero: true },
	settings: {
		unlockToast: true,
		stickers: true,
		ctaLabel: '',
		emptyHint: '',
	},
	products: [ product( 1, 'Cookie' ), product( 2, 'Tea' ) ],
	money: {
		symbol: '$',
		position: 'left',
		decimals: 2,
		decimalSeparator: '.',
		thousandSeparator: ',',
	},
	now: '2026-01-01T00:00:00Z',
	cart: { nonce: 'n', addUrl: '/add', cartUrl: '/cart/' },
	edit: null,
} );

const addButtons = () =>
	screen.getAllByRole( 'button', { name: /^add .+ to box$/i } );

const templateSlugs = [
	'spotlight',
	'clean',
	'steps',
	'gift',
	'bold',
	'pastel',
	'editorial',
	'night',
	'split',
	'compact',
];

beforeEach( () => {
	window.sessionStorage.clear();
	addBoxToCart.mockReset();
} );

it( 'builds a box, unlocks a tier and goes to the cart', async () => {
	addBoxToCart.mockResolvedValue( { ok: true, cartUrl: '/cart/' } );
	const navigate = jest.fn();
	render( <Builder payload={ payload() } navigate={ navigate } /> );

	fireEvent.click( addButtons()[ 0 ] );
	fireEvent.click( addButtons()[ 0 ] );

	expect( await screen.findByText( /You unlocked 10% off/ ) ).toBeTruthy();
	fireEvent.click(
		screen.getByRole( 'button', { name: /add box to cart/i } )
	);
	await waitFor( () => expect( navigate ).toHaveBeenCalledWith( '/cart/' ) );
	expect( addBoxToCart.mock.calls[ 0 ][ 0 ].rows ).toEqual( [
		{ product_id: 1, variation_id: 0, qty: 1 },
		{ product_id: 2, variation_id: 0, qty: 1 },
	] );
} );

it( 'shows the server message when adding fails', async () => {
	addBoxToCart.mockResolvedValue( {
		ok: false,
		code: 'out_of_stock',
		message: 'Tea is sold out.',
	} );
	render( <Builder payload={ payload() } navigate={ jest.fn() } /> );
	fireEvent.click( addButtons()[ 0 ] );
	fireEvent.click( addButtons()[ 0 ] );
	fireEvent.click(
		screen.getByRole( 'button', { name: /add box to cart/i } )
	);
	expect( await screen.findByText( 'Tea is sold out.' ) ).toBeTruthy();
} );

it( 'keeps the box across a reload, and stores nothing in preview', () => {
	const { unmount } = render( <Builder payload={ payload() } /> );
	fireEvent.click( addButtons()[ 0 ] );
	unmount();
	expect( window.sessionStorage.getItem( 'mmbb:box:5' ) ).toContain(
		'"items":[1]'
	);

	window.sessionStorage.clear();
	render( <Builder payload={ payload() } preview /> );
	fireEvent.click( addButtons()[ 0 ] );
	expect( window.sessionStorage.getItem( 'mmbb:box:5' ) ).toBeNull();
} );

it.each( templateSlugs )(
	'renders the %s template through the shared builder',
	( template ) => {
		const data = payload();
		data.config.design.template = template;
		const { container } = render( <Builder payload={ data } preview /> );
		expect(
			container.querySelector( `.mmbb-template--${ template }` )
		).toBeTruthy();
		expect( addButtons() ).toHaveLength( 2 );
	}
);

it.each( [
	[ 'editorial', '.mmbb-editorial__intro' ],
	[ 'night', '.mmbb-night__ring' ],
	[ 'split', '.mmbb-split__intro' ],
	[ 'compact', '.mmbb-compact__tiers' ],
] )( 'renders purpose-built %s template chrome', ( template, selector ) => {
	const data = payload();
	data.config.design.template = template;
	const { container } = render( <Builder payload={ data } preview /> );
	expect( container.querySelector( selector ) ).toBeTruthy();
} );

it.each( [ 'night', 'compact' ] )(
	'uses the designed summary bar for %s at desktop width',
	( template ) => {
		const data = payload();
		data.config.design.template = template;
		render( <Builder payload={ data } preview /> );
		expect(
			screen.getByRole( 'button', {
				name: /your box, 0 of 3. open details/i,
			} )
		).toBeTruthy();
	}
);

it( 'uses editorial line items instead of the shared slot grid', () => {
	const data = payload();
	data.config.design.template = 'editorial';
	const { container } = render( <Builder payload={ data } preview /> );
	fireEvent.click( addButtons()[ 0 ] );
	expect( container.querySelector( '.mmbb-panel__lines' ) ).toBeTruthy();
	expect( container.querySelector( '.mmbb-panel .mmbb-slots' ) ).toBeNull();
} );

it( 'keeps Compact in its three-column desktop state at 640px', () => {
	const data = payload();
	data.config.design.template = 'compact';
	const oldWidth = window.innerWidth;
	Object.defineProperty( window, 'innerWidth', {
		configurable: true,
		value: 640,
	} );
	const { container } = render( <Builder payload={ data } preview /> );
	expect(
		container.querySelector( '.mmbb-template--compact .is-wide' )
	).toBeTruthy();
	Object.defineProperty( window, 'innerWidth', {
		configurable: true,
		value: oldWidth,
	} );
} );

it.each( templateSlugs )( 'uses the phone summary for %s', ( template ) => {
	const data = payload();
	data.config.design.template = template;
	const oldWidth = window.innerWidth;
	Object.defineProperty( window, 'innerWidth', {
		configurable: true,
		value: 390,
	} );
	render( <Builder payload={ data } preview /> );
	expect(
		screen.getByRole( 'button', {
			name: /your box, 0 of 3. open details/i,
		} )
	).toBeTruthy();
	Object.defineProperty( window, 'innerWidth', {
		configurable: true,
		value: oldWidth,
	} );
} );

it( 'uses the sticky summary and drawer at phone width', async () => {
	const oldWidth = window.innerWidth;
	Object.defineProperty( window, 'innerWidth', {
		configurable: true,
		value: 390,
	} );
	const root = document.createElement( 'div' );
	root.className = 'mmbb-root mmbb-builder';
	document.body.appendChild( root );
	const { unmount } = render( <Builder payload={ payload() } preview />, {
		container: root,
	} );
	await waitFor( () =>
		expect( root.classList.contains( 'is-mmbb-narrow' ) ).toBe( true )
	);
	const opener = screen.getByRole( 'button', {
		name: /your box, 0 of 3. open details/i,
	} );
	opener.focus();
	fireEvent.click( opener );
	expect(
		screen.getByRole( 'dialog', { name: 'Holiday box' } )
	).toBeTruthy();
	fireEvent.keyDown( document, { key: 'Escape' } );
	expect( screen.queryByRole( 'dialog' ) ).toBeNull();
	expect( document.activeElement ).toBe( opener );
	unmount();
	root.remove();
	Object.defineProperty( window, 'innerWidth', {
		configurable: true,
		value: oldWidth,
	} );
} );

it( 'falls back to Spotlight for an unknown template', () => {
	const data = payload();
	data.config.design.template = 'nope';
	const { container } = render( <Builder payload={ data } preview /> );
	expect(
		container.querySelector( '.mmbb-template--spotlight' )
	).toBeTruthy();
} );

const fixedPayload = ( sizes ) => {
	const data = payload();
	data.config.type = 'fixed';
	data.config.tiers = [];
	data.config.sizes = sizes;
	return data;
};

const size = ( qty ) => ( {
	qty,
	discount_type: 'percent',
	value: 25,
	tag: '',
} );

it( 'asks for a box size when there is more than one', () => {
	render( <Builder payload={ fixedPayload( [ size( 2 ), size( 4 ) ] ) } /> );
	expect( screen.getByText( 'Pick a box size' ) ).toBeTruthy();
} );

it( 'keeps the picks when a smaller size is chosen and blocks the cart until they fit', () => {
	render( <Builder payload={ fixedPayload( [ size( 2 ), size( 4 ) ] ) } /> );
	const [ small, big ] = screen.getAllByRole( 'radio' );

	fireEvent.click( big );
	fireEvent.click( addButtons()[ 0 ] );
	fireEvent.click( addButtons()[ 0 ] );
	screen
		.getAllByRole( 'button', { name: 'Increase' } )
		.forEach( ( button ) => fireEvent.click( button ) );
	expect(
		screen.getByRole( 'button', { name: /add box to cart/i } ).disabled
	).toBe( false );

	fireEvent.click( small );
	expect(
		screen.getByText( 'Remove 2 items to fit a box of 2' )
	).toBeTruthy();
	const blocked = screen.getByRole( 'button', {
		name: /remove 2 items to continue/i,
	} );
	expect( blocked.disabled ).toBe( true );
	fireEvent.click( blocked );
	expect( addBoxToCart ).not.toHaveBeenCalled();

	// Nothing was lost: the bigger size takes the same picks again.
	fireEvent.click( big );
	expect( screen.queryByText( /to fit a box of/ ) ).toBeNull();
	expect(
		screen.getByRole( 'button', { name: /add box to cart/i } ).disabled
	).toBe( false );
} );

it( 'skips the box size step when there is only one size', () => {
	render( <Builder payload={ fixedPayload( [ size( 2 ) ] ) } /> );
	expect( screen.queryByText( 'Pick a box size' ) ).toBeNull();
	expect( screen.queryByText( 'Step 1' ) ).toBeNull();
	// The only size is already chosen, so products can be added straight away.
	fireEvent.click( addButtons()[ 0 ] );
	fireEvent.click( addButtons()[ 0 ] );
	expect(
		screen.getByRole( 'button', { name: /add box to cart/i } )
	).toBeTruthy();
} );

it( 'shows the headline and intro unless they are turned off', () => {
	const data = payload();
	data.config.design.intro = 'Pick your favourites.';
	const first = render( <Builder payload={ data } /> );
	expect(
		first.container.querySelector( '.mmbb-hero__headline' )
	).toBeTruthy();
	expect( first.container.querySelector( '.mmbb-hero__intro' ) ).toBeTruthy();
	first.unmount();

	data.config.design.show_headline = false;
	data.config.design.show_intro = false;
	const second = render( <Builder payload={ data } /> );
	expect(
		second.container.querySelector( '.mmbb-hero__headline' )
	).toBeNull();
	expect( second.container.querySelector( '.mmbb-hero__intro' ) ).toBeNull();
	expect( second.container.querySelector( '.mmbb-hero' ) ).toBeTruthy();
} );

it( 'says why a product stops at its per-box limit while the box has room', () => {
	const data = payload();
	data.config.box.max_per_product = 2;
	render( <Builder payload={ data } /> );
	fireEvent.click( addButtons()[ 0 ] );
	expect( screen.queryByText( 'Up to 2 per box' ) ).toBeNull();
	fireEvent.click(
		screen.getAllByRole( 'button', { name: 'Increase' } )[ 0 ]
	);
	expect( screen.getByText( 'Up to 2 per box' ) ).toBeTruthy();
} );

it( 'says One per box when a box takes one of each', () => {
	const data = payload();
	data.config.box.allow_duplicates = false;
	render( <Builder payload={ data } /> );
	fireEvent.click( addButtons()[ 0 ] );
	expect( screen.getByText( 'One per box' ) ).toBeTruthy();
} );

it( 'shows no limit note once the whole box is full', () => {
	const data = payload();
	data.config.box.capacity = 2;
	data.config.box.allow_duplicates = false;
	data.config.tiers = [ { qty: 2, discount_type: 'percent', value: 10 } ];
	render( <Builder payload={ data } /> );
	fireEvent.click( addButtons()[ 0 ] );
	fireEvent.click( addButtons()[ 0 ] );
	expect( screen.queryByText( 'One per box' ) ).toBeNull();
} );
