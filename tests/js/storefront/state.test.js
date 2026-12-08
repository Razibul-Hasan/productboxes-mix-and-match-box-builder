import {
	countdownEnd,
	createEnv,
	emptyState,
	overBy,
	reducer,
	restore,
	tierReached,
	priceBox,
} from '../../../src/storefront/state';

const product = ( id, extra = {} ) => ( {
	id,
	product_id: id,
	variation_id: 0,
	name: `P${ id }`,
	price: 500,
	categories: [],
	stock: null,
	...extra,
} );

const baseBox = {
	capacity: 4,
	min_items: 1,
	allow_duplicates: true,
	max_per_product: 2,
	hide_sold_out: false,
};

const payload = (
	config = {},
	products = [ 1, 2, 3 ].map( ( i ) => product( i ) )
) => ( {
	config: {
		type: 'tiered',
		box: baseBox,
		tiers: [
			{ qty: 2, discount_type: 'percent', value: 10 },
			{ qty: 4, discount_type: 'percent', value: 20 },
		],
		sizes: [],
		bundle: { qty: 3, price: 10 },
		extras: { gift_message: true, gift_wrap: { enabled: true, fee: 2 } },
		caps: {},
		...config,
	},
	products,
} );

const run = ( env, state, ...actions ) =>
	actions.reduce( ( s, a ) => reducer( s, a, env ), state );

describe( 'builder reducer', () => {
	it( 'adds up to the per-product limit and the capacity', () => {
		const env = createEnv( payload() );
		let s = run(
			env,
			emptyState( env ),
			{ type: 'add', id: 1 },
			{ type: 'add', id: 1 },
			{ type: 'add', id: 1 }
		);
		expect( s.items ).toEqual( [ 1, 1 ] );
		s = run(
			env,
			s,
			{ type: 'add', id: 2 },
			{ type: 'add', id: 2 },
			{ type: 'add', id: 3 }
		);
		expect( s.items ).toHaveLength( 4 );
	} );

	it( 'allows one of each when duplicates are off', () => {
		const env = createEnv(
			payload( { box: { ...baseBox, allow_duplicates: false } } )
		);
		const s = run(
			env,
			emptyState( env ),
			{ type: 'add', id: 1 },
			{ type: 'add', id: 1 }
		);
		expect( s.items ).toEqual( [ 1 ] );
	} );

	it( 'honours a per-product cap and known stock', () => {
		const env = createEnv(
			payload( { caps: { 1: 1 } }, [
				product( 1 ),
				product( 2, { stock: 1 } ),
				product( 3, { stock: 0 } ),
			] )
		);
		const s = run(
			env,
			emptyState( env ),
			{ type: 'add', id: 1 },
			{ type: 'add', id: 1 },
			{ type: 'add', id: 2 },
			{ type: 'add', id: 2 },
			{ type: 'add', id: 3 }
		);
		expect( s.items ).toEqual( [ 1, 2 ] );
	} );

	it( 'ignores unknown products', () => {
		const env = createEnv( payload() );
		expect(
			run( env, emptyState( env ), { type: 'add', id: 99 } ).items
		).toEqual( [] );
	} );

	it( 'sets a quantity up and down', () => {
		const env = createEnv( payload() );
		let s = run(
			env,
			emptyState( env ),
			{ type: 'setQty', id: 1, qty: 2 },
			{ type: 'add', id: 2 }
		);
		expect( s.items ).toEqual( [ 1, 1, 2 ] );
		s = run( env, s, { type: 'setQty', id: 1, qty: 1 } );
		expect( s.items ).toEqual( [ 1, 2 ] );
		s = run( env, s, { type: 'removeAt', index: 0 } );
		expect( s.items ).toEqual( [ 2 ] );
	} );

	it( 'keeps the picks when a smaller size is chosen and reports the overflow', () => {
		const env = createEnv(
			payload( {
				type: 'fixed',
				sizes: [
					{ qty: 2, discount_type: 'percent', value: 5 },
					{ qty: 4, discount_type: 'percent', value: 10 },
				],
			} )
		);
		let s = emptyState( env );
		expect( s.size ).toBe( 2 );
		s = run(
			env,
			s,
			{ type: 'setSize', size: 4 },
			{ type: 'add', id: 1 },
			{ type: 'add', id: 2 },
			{ type: 'add', id: 3 },
			{ type: 'add', id: 3 }
		);
		expect( s.items ).toHaveLength( 4 );
		expect( overBy( env, s ) ).toBe( 0 );

		s = run( env, s, { type: 'setSize', size: 2 } );
		expect( s.size ).toBe( 2 );
		expect( s.items ).toEqual( [ 1, 2, 3, 3 ] );
		expect( overBy( env, s ) ).toBe( 2 );

		// Nothing more fits until the box is back within its size.
		expect( run( env, s, { type: 'add', id: 1 } ).items ).toHaveLength( 4 );
		s = run( env, s, { type: 'setQty', id: 3, qty: 0 } );
		expect( s.items ).toEqual( [ 1, 2 ] );
		expect( overBy( env, s ) ).toBe( 0 );

		// Back to the bigger size: nothing was lost on the way.
		s = run(
			env,
			s,
			{ type: 'add', id: 3 },
			{ type: 'setSize', size: 4 },
			{ type: 'add', id: 3 }
		);
		expect( s.items ).toEqual( [ 1, 2, 3 ] );
		expect( run( env, s, { type: 'setSize', size: 7 } ).size ).toBe( 4 );
	} );

	it( 'never reports an overflow for a box within its capacity', () => {
		const env = createEnv( payload() );
		const s = run(
			env,
			emptyState( env ),
			{ type: 'add', id: 1 },
			{ type: 'add', id: 2 }
		);
		expect( overBy( env, s ) ).toBe( 0 );
	} );

	it( 'restores a saved box that is over its size by keeping what fits', () => {
		const env = createEnv(
			payload( {
				type: 'fixed',
				sizes: [
					{ qty: 2, discount_type: 'percent', value: 5 },
					{ qty: 4, discount_type: 'percent', value: 10 },
				],
			} )
		);
		const s = restore( env, { items: [ 1, 2, 3 ], size: 2, gift: null } );
		expect( s.items ).toEqual( [ 1, 2 ] );
		expect( overBy( env, s ) ).toBe( 0 );
	} );

	it( 'keeps only the gift options the campaign offers', () => {
		const env = createEnv(
			payload( {
				extras: {
					gift_message: false,
					gift_wrap: { enabled: true, fee: 0 },
				},
			} )
		);
		const s = run( env, emptyState( env ), {
			type: 'gift',
			gift: { enabled: true, message: 'hi' },
		} );
		expect( s.gift ).toEqual( {
			enabled: true,
			message: '',
			to: '',
			from: '',
			hide_prices: false,
		} );
	} );

	it( 'keeps gift note names and hides prices by default when offered', () => {
		const extras = {
			gift_message: true,
			gift_note: { names: true, hide_prices: true },
			gift_wrap: { enabled: false, fee: 0 },
		};
		const env = createEnv( payload( { extras } ) );
		let s = run( env, emptyState( env ), {
			type: 'gift',
			gift: { to: 'Sara', from: 'R'.repeat( 60 ), message: 'Hi' },
		} );
		expect( s.gift.to ).toBe( 'Sara' );
		expect( s.gift.from ).toHaveLength( 40 );
		expect( s.gift.hide_prices ).toBe( true );
		s = run( env, s, { type: 'gift', gift: { hide_prices: false } } );
		expect( s.gift.hide_prices ).toBe( false );

		// Without the names option, To and From are dropped.
		const plain = createEnv(
			payload( { extras: { ...extras, gift_note: { names: false } } } )
		);
		const p = run( plain, emptyState( plain ), {
			type: 'gift',
			gift: { to: 'Sara' },
		} );
		expect( p.gift.to ).toBe( '' );
		expect( p.gift.hide_prices ).toBe( false );
	} );

	it( 'restores saved picks and drops what is no longer allowed', () => {
		const env = createEnv( payload() );
		const s = restore( env, {
			items: [ 1, 1, 1, 99, 2 ],
			size: 0,
			gift: { enabled: true, message: 'x' },
		} );
		expect( s.items ).toEqual( [ 1, 1, 2 ] );
		expect( s.gift.enabled ).toBe( true );
		expect( restore( env, null ).items ).toEqual( [] );
	} );

	it( 'prices the box with the shared engine', () => {
		const env = createEnv( payload() );
		const s = run(
			env,
			emptyState( env ),
			{ type: 'add', id: 1 },
			{ type: 'add', id: 2 }
		);
		const q = priceBox( env, s, 2 );
		expect( q.subtotal ).toBe( 1000 );
		expect( q.discount ).toBe( 100 );
		expect( q.total ).toBe( 900 );
	} );
} );

describe( 'helpers', () => {
	it( 'finds the reached tier', () => {
		const { config } = payload();
		expect( tierReached( config, 1 ) ).toBe( 0 );
		expect( tierReached( config, 3 ) ).toBe( 2 );
		expect( tierReached( { ...config, type: 'fixed' }, 4 ) ).toBe( 0 );
	} );

	it( 'shows a countdown only inside the window', () => {
		const now = Date.parse( '2026-01-10T00:00:00Z' );
		const end = '2026-01-12T00:00:00Z';
		expect( countdownEnd( { end, countdown_days: 3 }, now ) ).toBe( end );
		expect( countdownEnd( { end, countdown_days: 1 }, now ) ).toBeNull();
		expect(
			countdownEnd( { end: null, countdown_days: 3 }, now )
		).toBeNull();
		expect( countdownEnd( { end, countdown_days: 0 }, now ) ).toBeNull();
		expect(
			countdownEnd( { end, countdown_days: 3 }, Date.parse( end ) + 1 )
		).toBeNull();
	} );

	it( 'counts an always-on campaign to its own time until it passes', () => {
		const now = Date.parse( '2026-01-10T00:00:00Z' );
		const countTo = '2026-03-01T00:00:00Z';
		const schedule = {
			end: null,
			countdown_days: 7,
			countdown_end: countTo,
		};
		expect( countdownEnd( schedule, now ) ).toBe( countTo );
		expect(
			countdownEnd( { ...schedule, countdown_days: 0 }, now )
		).toBeNull();
		expect(
			countdownEnd( schedule, Date.parse( countTo ) + 1 )
		).toBeNull();
		// An end date wins over the custom time.
		expect(
			countdownEnd(
				{ ...schedule, end: '2026-01-12T00:00:00Z', countdown_days: 3 },
				now
			)
		).toBe( '2026-01-12T00:00:00Z' );
	} );
} );
