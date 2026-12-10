import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import Builder from '../../../src/storefront/Builder';
import { addBoxToCart } from '../../../src/storefront/api';
import {
	capacityFor,
	cartRows,
	createEnv,
	curatedRows,
	emptyState,
	priceBox,
	reducer,
	restore,
} from '../../../src/storefront/state';

jest.mock( '../../../src/storefront/api', () => ( {
	addBoxToCart: jest.fn(),
} ) );

const entry = ( id, name, extra = {} ) => ( {
	id,
	product_id: id,
	variation_id: 0,
	name,
	meta: '',
	price: 1000,
	compare_at: 0,
	stock: null,
	image: null,
	categories: [],
	badge: null,
	...extra,
} );

// Candle (simple, required), Soap (two sizes) and Tea (simple): a set of three rows.
const products = () => [
	entry( 1, 'Candle' ),
	entry( 21, 'Soap', {
		product_id: 2,
		variation_id: 21,
		meta: 'Size: 50ml',
		price: 500,
	} ),
	entry( 22, 'Soap', {
		product_id: 2,
		variation_id: 22,
		meta: 'Size: 100ml',
		price: 800,
	} ),
	entry( 3, 'Tea', { price: 700 } ),
];

const payload = ( curated = {}, list = products() ) => ( {
	id: 5,
	title: 'Spa set',
	status: 'active',
	preview: false,
	config: {
		type: 'curated',
		box: {
			capacity: 12,
			min_items: 1,
			allow_duplicates: false,
			max_per_product: 1,
			hide_sold_out: false,
		},
		tiers: [],
		sizes: [],
		bundle: { qty: 3, price: 0 },
		curated: {
			discount_type: 'percent',
			value: 10,
			required: [ 1 ],
			set_size: 3,
			...curated,
		},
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
	products: list,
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

const run = ( env, state, ...actions ) =>
	actions.reduce( ( s, a ) => reducer( s, a, env ), state );

describe( 'curated state', () => {
	it( 'groups the products into rows by parent, in list order', () => {
		const env = createEnv( payload() );
		const rows = curatedRows( env );
		expect( rows.map( ( row ) => row.productId ) ).toEqual( [ 1, 2, 3 ] );
		expect( rows[ 1 ].options.map( ( o ) => o.id ) ).toEqual( [ 21, 22 ] );
		expect( rows.map( ( row ) => row.required ) ).toEqual( [
			true,
			false,
			false,
		] );
		expect( capacityFor( env.config, 0 ) ).toBe( 3 );
	} );

	it( 'is no row set for other types', () => {
		const data = payload();
		data.config.type = 'tiered';
		expect( curatedRows( createEnv( data ) ) ).toEqual( [] );
	} );

	it( 'starts with every row on, on its first option', () => {
		const env = createEnv( payload() );
		const state = emptyState( env );
		expect( state.items ).toEqual( [ 1, 21, 3 ] );
		expect( state.choice ).toEqual( { 1: 1, 2: 21, 3: 3 } );
	} );

	it( 'starts a sold-out row off and skips a sold-out first option', () => {
		const list = products();
		list[ 0 ].stock = 0;
		list[ 1 ].stock = 0;
		const env = createEnv( payload( { required: [] }, list ) );
		const state = emptyState( env );
		expect( state.items ).toEqual( [ 22, 3 ] );
		expect( state.choice[ 1 ] ).toBe( 1 );
		expect( state.choice[ 2 ] ).toBe( 22 );
		// A sold-out row cannot be switched on.
		expect(
			run( env, state, { type: 'toggleRow', productId: 1, on: true } )
		).toBe( state );
	} );

	it( 'switches a row off and on, and keeps the rows in order', () => {
		const env = createEnv( payload( { required: [] } ) );
		let state = run( env, emptyState( env ), {
			type: 'toggleRow',
			productId: 2,
			on: false,
		} );
		expect( state.items ).toEqual( [ 1, 3 ] );
		state = run(
			env,
			state,
			{ type: 'toggleRow', productId: 1, on: false },
			{ type: 'toggleRow', productId: 2, on: true }
		);
		expect( state.items ).toEqual( [ 21, 3 ] );
		state = run( env, state, {
			type: 'toggleRow',
			productId: 1,
			on: true,
		} );
		expect( state.items ).toEqual( [ 1, 21, 3 ] );
	} );

	it( 'locks a required row on', () => {
		const env = createEnv( payload() );
		const state = emptyState( env );
		expect(
			run( env, state, { type: 'toggleRow', productId: 1, on: false } )
		).toBe( state );
	} );

	it( 'switches the option of a row and keeps row order', () => {
		const env = createEnv( payload() );
		let state = run( env, emptyState( env ), {
			type: 'pickOption',
			productId: 2,
			id: 22,
		} );
		expect( state.items ).toEqual( [ 1, 22, 3 ] );
		// A row that is off remembers the option it was switched to.
		state = run(
			env,
			state,
			{ type: 'toggleRow', productId: 2, on: false },
			{ type: 'pickOption', productId: 2, id: 21 }
		);
		expect( state.items ).toEqual( [ 1, 3 ] );
		state = run( env, state, {
			type: 'toggleRow',
			productId: 2,
			on: true,
		} );
		expect( state.items ).toEqual( [ 1, 21, 3 ] );
	} );

	it( 'ignores unknown rows, foreign and sold-out options (22) and box actions', () => {
		const list = products();
		list[ 2 ].stock = 0;
		const env = createEnv( payload( {}, list ) );
		const state = emptyState( env );
		[
			{ type: 'toggleRow', productId: 99, on: false },
			{ type: 'pickOption', productId: 2, id: 3 },
			{ type: 'pickOption', productId: 2, id: 22 },
			{ type: 'add', id: 3 },
			{ type: 'setQty', id: 3, qty: 2 },
			{ type: 'removeAt', index: 0 },
			{ type: 'setSize', size: 6 },
		].forEach( ( action ) => {
			expect( run( env, state, action ) ).toBe( state );
		} );
	} );

	it( 'restores one pick per row and forces required rows on', () => {
		const env = createEnv( payload() );
		const state = restore( env, {
			items: [ 22, 21, 99, 3 ],
			choice: { 2: 22 },
		} );
		expect( state.items ).toEqual( [ 1, 22, 3 ] );
		expect( state.choice[ 2 ] ).toBe( 22 );
	} );

	it( 'restores a row left off and falls back when nothing is valid', () => {
		const env = createEnv( payload( { required: [] } ) );
		expect( restore( env, { items: [ 3 ] } ).items ).toEqual( [ 3 ] );
		expect( restore( env, { items: [ 99 ] } ).items ).toEqual( [
			1, 21, 3,
		] );
		expect( restore( env, null ).items ).toEqual( [ 1, 21, 3 ] );
	} );

	it( 'drops a saved pick that is now sold out', () => {
		const list = products();
		list[ 3 ].stock = 0;
		const env = createEnv( payload( { required: [] }, list ) );
		expect( restore( env, { items: [ 1, 3 ] } ).items ).toEqual( [ 1 ] );
	} );

	it( 'prices the full set with the discount and a partial set without', () => {
		const env = createEnv( payload() );
		const full = priceBox( env, emptyState( env ), 2 );
		expect( full.valid ).toBe( true );
		expect( full.tier ).toEqual( {
			qty: 3,
			discount_type: 'percent',
			value: 10,
		} );
		expect( full.subtotal ).toBe( 2200 );
		expect( full.total ).toBe( 1980 );

		const partial = priceBox(
			env,
			run( createEnv( payload( { required: [] } ) ), emptyState( env ), {
				type: 'toggleRow',
				productId: 3,
				on: false,
			} ),
			2
		);
		expect( partial.valid ).toBe( true );
		expect( partial.tier ).toBeNull();
		expect( partial.next.needed ).toBe( 1 );
		expect( partial.total ).toBe( 1500 );
	} );

	it( 'builds one cart row per row that is on', () => {
		const env = createEnv( payload() );
		const state = run( env, emptyState( env ), {
			type: 'pickOption',
			productId: 2,
			id: 22,
		} );
		expect( cartRows( env, state ) ).toEqual( [
			{ product_id: 1, variation_id: 0, qty: 1 },
			{ product_id: 2, variation_id: 22, qty: 1 },
			{ product_id: 3, variation_id: 0, qty: 1 },
		] );
	} );
} );

describe( 'curated view', () => {
	beforeEach( () => {
		window.sessionStorage.clear();
		addBoxToCart.mockReset();
	} );

	it( 'shows the full set with the old price struck through', () => {
		const { container } = render(
			<Builder payload={ payload() } navigate={ jest.fn() } />
		);
		expect( screen.getByText( /Full set · 10% off/ ) ).toBeTruthy();
		expect(
			container.querySelector( '.mmbb-price__old' ).textContent
		).toMatch( /\$22\.00/ );
		expect(
			container.querySelector( '.mmbb-price__now' ).textContent
		).toMatch( /\$19\.80/ );
		expect(
			screen.getByRole( 'button', { name: 'Add the set to cart' } )
		).toBeTruthy();
		// No product grid, no panel.
		expect( container.querySelector( '.mmbb-builder__grid' ) ).toBeNull();
		expect( container.querySelector( '.mmbb-panel' ) ).toBeNull();
	} );

	it( 'locks required rows and offers option pills', () => {
		render( <Builder payload={ payload() } navigate={ jest.fn() } /> );
		const required = screen.getByRole( 'switch', {
			name: 'Include Candle',
		} );
		expect( required.disabled ).toBe( true );
		expect( required.checked ).toBe( true );
		expect( screen.getByText( 'Required' ) ).toBeTruthy();
		expect(
			screen.getByRole( 'radiogroup', {
				name: 'Choose an option for Soap',
			} )
		).toBeTruthy();
		expect(
			screen
				.getByRole( 'radio', { name: 'Size: 50ml' } )
				.getAttribute( 'aria-checked' )
		).toBe( 'true' );
	} );

	it( 'drops the discount wording when a row is switched off', () => {
		render( <Builder payload={ payload() } navigate={ jest.fn() } /> );
		fireEvent.click(
			screen.getByRole( 'switch', { name: 'Include Tea' } )
		);
		expect(
			screen.getByText( 'Take the full set to save 10%' )
		).toBeTruthy();
		expect(
			screen.getByRole( 'button', { name: 'Add 2 to cart' } )
		).toBeTruthy();
		expect( screen.queryByText( /Full set · / ) ).toBeNull();
		fireEvent.click(
			screen.getByRole( 'switch', { name: 'Include Tea' } )
		);
		expect( screen.getByText( /Full set · 10% off/ ) ).toBeTruthy();
	} );

	it( 'adds one row per row that is on', async () => {
		addBoxToCart.mockResolvedValue( { ok: true, cartUrl: '/cart/' } );
		const navigate = jest.fn();
		render( <Builder payload={ payload() } navigate={ navigate } /> );
		fireEvent.click( screen.getByRole( 'radio', { name: 'Size: 100ml' } ) );
		fireEvent.click(
			screen.getByRole( 'switch', { name: 'Include Tea' } )
		);
		fireEvent.click(
			screen.getByRole( 'button', { name: 'Add 2 to cart' } )
		);
		await waitFor( () =>
			expect( navigate ).toHaveBeenCalledWith( '/cart/' )
		);
		const call = addBoxToCart.mock.calls[ 0 ][ 0 ];
		expect( call.rows ).toEqual( [
			{ product_id: 1, variation_id: 0, qty: 1 },
			{ product_id: 2, variation_id: 22, qty: 1 },
		] );
		expect( call.size ).toBe( 0 );
	} );

	it( 'asks for at least one item when every free row is off', () => {
		const data = payload( { required: [] } );
		render( <Builder payload={ data } navigate={ jest.fn() } /> );
		[ 'Candle', 'Soap', 'Tea' ].forEach( ( name ) =>
			fireEvent.click(
				screen.getByRole( 'switch', { name: `Include ${ name }` } )
			)
		);
		const cta = screen.getByRole( 'button', {
			name: 'Choose at least one item',
		} );
		expect( cta.disabled ).toBe( true );
	} );

	it( 'says so when a row is sold out and shows no discount wording', () => {
		const list = products();
		list[ 3 ].stock = 0;
		render(
			<Builder payload={ payload( {}, list ) } navigate={ jest.fn() } />
		);
		expect(
			screen.getByText( 'The full set isn’t available right now.' )
		).toBeTruthy();
		expect( screen.getByText( 'Sold out' ) ).toBeTruthy();
		expect( screen.queryByText( /Full set · / ) ).toBeNull();
		expect( screen.queryByText( /Take the full set/ ) ).toBeNull();
		expect(
			screen.getByRole( 'switch', { name: 'Include Tea' } ).disabled
		).toBe( true );
	} );

	it( 'still shows a sold-out row when sold-out products are hidden', () => {
		const list = products();
		list[ 3 ].stock = 0;
		const data = payload( {}, list );
		data.config.box.hide_sold_out = true;
		render( <Builder payload={ data } navigate={ jest.fn() } /> );
		// The server counts the row in the set, so the shopper must see why it can't be full.
		expect(
			screen.getByText( 'The full set isn’t available right now.' )
		).toBeTruthy();
		expect(
			screen.getByRole( 'switch', { name: 'Include Tea' } ).disabled
		).toBe( true );
	} );

	it( 'uses a select for more than four options', () => {
		const list = [
			entry( 1, 'Candle' ),
			...[ 1, 2, 3, 4, 5 ].map( ( n ) =>
				entry( 30 + n, 'Soap', {
					product_id: 2,
					variation_id: 30 + n,
					meta: `Size ${ n }`,
				} )
			),
		];
		render(
			<Builder
				payload={ payload( { set_size: 2, required: [] }, list ) }
				navigate={ jest.fn() }
			/>
		);
		const select = screen.getByRole( 'combobox', {
			name: 'Choose an option for Soap',
		} );
		fireEvent.change( select, { target: { value: '34' } } );
		expect( select.value ).toBe( '34' );
	} );

	it( 'shows the add to cart button in the box colours in the editor preview, and adds nothing', () => {
		render( <Builder payload={ payload() } preview /> );
		const button = screen.getByRole( 'button', {
			name: 'Add the set to cart',
		} );
		expect( button.disabled ).toBe( false );
		fireEvent.click( button );
		expect( addBoxToCart ).not.toHaveBeenCalled();
		expect(
			screen.getByText( 'Add to cart is turned off in the editor.' )
		).toBeTruthy();
	} );

	it( 'drops the big image and sticks the footer at phone width', async () => {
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
		expect( root.querySelector( '.mmbb-curated__stage' ) ).toBeNull();
		expect(
			root.querySelector( '.mmbb-curated__footer.is-sticky' )
		).not.toBeNull();
		unmount();
		root.remove();
		Object.defineProperty( window, 'innerWidth', {
			configurable: true,
			value: oldWidth,
		} );
	} );
} );
