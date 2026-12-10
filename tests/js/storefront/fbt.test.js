import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import Builder from '../../../src/storefront/Builder';
import { addBoxToCart } from '../../../src/storefront/api';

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

// Laces (the page's product) and four suggestions, one more than the block may show.
const products = () => [
	entry( 10, 'Laces', { price: 300 } ),
	entry( 11, 'Smoothie', { price: 300, url: '/product/smoothie/' } ),
	entry( 12, 'Spinach', { price: 300 } ),
	entry( 13, 'Vanilla', { price: 120, compare_at: 200 } ),
	entry( 14, 'Extra', { price: 100 } ),
];

const payload = ( fbt = {}, list = products() ) => ( {
	id: 7,
	title: 'Laces offer',
	status: 'active',
	preview: false,
	config: {
		type: 'fbt',
		fbt: { anchor: 10, max: 3, title: '', ...fbt },
		box: {
			capacity: 4,
			min_items: 1,
			allow_duplicates: false,
			max_per_product: 1,
			hide_sold_out: false,
		},
		tiers: [
			{ qty: 2, discount_type: 'percent', value: 5 },
			{ qty: 3, discount_type: 'percent', value: 10 },
			{ qty: 4, discount_type: 'percent', value: 15 },
		],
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

const view = ( data = payload(), props = {} ) =>
	render( <Builder payload={ data } navigate={ jest.fn() } { ...props } /> );

describe( 'fbt view', () => {
	beforeEach( () => {
		window.sessionStorage.clear();
		addBoxToCart.mockReset();
	} );

	it( 'shows the default title, or the custom one', () => {
		const { unmount } = view();
		expect(
			screen.getByRole( 'heading', {
				name: 'Frequently bought together',
			} )
		).toBeTruthy();
		unmount();
		view( payload( { title: 'Goes well with' } ) );
		expect(
			screen.getByRole( 'heading', { name: 'Goes well with' } )
		).toBeTruthy();
	} );

	it( 'lists this item without a checkbox, then ticked suggestions', () => {
		const { container } = view();
		const rows = screen.getAllByRole( 'listitem' );
		expect( rows ).toHaveLength( 4 );
		expect( rows[ 0 ].textContent ).toMatch( /This item/ );
		expect( rows[ 0 ].textContent ).toMatch( /Laces/ );
		expect( rows[ 0 ].querySelector( 'input' ) ).toBeNull();
		[ 'Smoothie', 'Spinach', 'Vanilla' ].forEach( ( name ) =>
			expect(
				screen.getByRole( 'checkbox', { name: `Include ${ name }` } )
					.checked
			).toBe( true )
		);
		// No hero, no panel, no grid.
		expect( container.querySelector( '.mmbb-hero' ) ).toBeNull();
		expect( container.querySelector( '.mmbb-panel' ) ).toBeNull();
		expect( container.querySelector( '.mmbb-builder__grid' ) ).toBeNull();
	} );

	it( 'respects the maximum number of suggestions', () => {
		view( payload( { max: 2 } ) );
		expect( screen.getAllByRole( 'checkbox' ) ).toHaveLength( 2 );
		expect( screen.queryByText( 'Vanilla' ) ).toBeNull();
		expect(
			screen.getByRole( 'button', { name: 'Add 3 items to cart' } )
		).toBeTruthy();
	} );

	it( 'links a row that has a product page and strikes a sale price', () => {
		const { container } = view();
		expect(
			screen
				.getByRole( 'link', { name: 'Smoothie' } )
				.getAttribute( 'href' )
		).toBe( '/product/smoothie/' );
		expect( screen.queryByRole( 'link', { name: 'Spinach' } ) ).toBeNull();
		const sale = container.querySelectorAll( '.mmbb-fbt__row s' );
		expect( sale ).toHaveLength( 1 );
		expect( sale[ 0 ].textContent ).toMatch( /\$2\.00/ );
	} );

	it( 'prices the ticked items with the tier ladder and a nudge', () => {
		const { container } = view();
		// 4 items = $10.20 at 15% off.
		expect(
			screen.getByRole( 'button', { name: 'Add 4 items to cart' } )
		).toBeTruthy();
		expect(
			container.querySelector( '.mmbb-fbt__summary .mmbb-price__old' )
				.textContent
		).toMatch( /\$10\.20/ );
		expect(
			container.querySelector( '.mmbb-fbt__summary .mmbb-price__now' )
				.textContent
		).toMatch( /\$8\.67/ );
		expect( screen.getByText( 'saving 15% now' ) ).toBeTruthy();

		fireEvent.click(
			screen.getByRole( 'checkbox', { name: 'Include Vanilla' } )
		);
		expect(
			screen.getByRole( 'button', { name: 'Add 3 items to cart' } )
		).toBeTruthy();
		expect(
			screen.getByText( 'Add 1 more to save 15% · saving 10% now' )
		).toBeTruthy();
		expect(
			container.querySelector( '.mmbb-fbt__summary .mmbb-price__now' )
				.textContent
		).toMatch( /\$8\.10/ );

		fireEvent.click(
			screen.getByRole( 'checkbox', { name: 'Include Spinach' } )
		);
		fireEvent.click(
			screen.getByRole( 'checkbox', { name: 'Include Smoothie' } )
		);
		// Only this item: one item, full price, the first tier still ahead.
		expect(
			screen.getByRole( 'button', { name: 'Add 1 item to cart' } )
				.disabled
		).toBe( false );
		expect( screen.getByText( 'Add 1 more to save 5%' ) ).toBeTruthy();
		expect(
			container.querySelector( '.mmbb-fbt__summary .mmbb-price__old' )
		).toBeNull();
	} );

	it( 'adds this item and the ticked ones, with the anchor product id', async () => {
		addBoxToCart.mockResolvedValue( { ok: true, cartUrl: '/cart/' } );
		const navigate = jest.fn();
		view( payload(), { navigate } );
		fireEvent.click(
			screen.getByRole( 'checkbox', { name: 'Include Spinach' } )
		);
		fireEvent.click(
			screen.getByRole( 'button', { name: 'Add 3 items to cart' } )
		);
		await waitFor( () =>
			expect( navigate ).toHaveBeenCalledWith( '/cart/' )
		);
		const call = addBoxToCart.mock.calls[ 0 ][ 0 ];
		expect( call.campaignId ).toBe( 7 );
		expect( call.anchor ).toBe( 10 );
		expect( call.rows ).toEqual( [
			{ product_id: 10, variation_id: 0, qty: 1 },
			{ product_id: 11, variation_id: 0, qty: 1 },
			{ product_id: 13, variation_id: 0, qty: 1 },
		] );
	} );

	it( 'shows the error when adding fails and lets the shopper retry', async () => {
		addBoxToCart.mockResolvedValue( {
			ok: false,
			code: 'x',
			message: 'Out of stock.',
		} );
		view();
		fireEvent.click(
			screen.getByRole( 'button', { name: 'Add 4 items to cart' } )
		);
		expect( await screen.findByText( 'Out of stock.' ) ).toBeTruthy();
		expect(
			screen.getByRole( 'button', { name: 'Add 4 items to cart' } )
				.disabled
		).toBe( false );
	} );

	it( 'leaves a sold-out suggestion unticked and unavailable', () => {
		const list = products();
		list[ 2 ].stock = 0;
		view( payload( {}, list ) );
		const box = screen.getByRole( 'checkbox', { name: 'Include Spinach' } );
		expect( box.checked ).toBe( false );
		expect( box.disabled ).toBe( true );
		expect( screen.getByText( 'Sold out' ) ).toBeTruthy();
		expect(
			screen.getByRole( 'button', { name: 'Add 3 items to cart' } )
		).toBeTruthy();
	} );

	it( 'shows add to cart as shoppers see it in the preview, and adds nothing', () => {
		view( payload(), { preview: true } );
		const button = screen.getByRole( 'button', {
			name: 'Add 4 items to cart',
		} );
		expect( button.disabled ).toBe( false );
		fireEvent.click( button );
		expect(
			screen.getByText( 'Add to cart is turned off in the editor.' )
		).toBeTruthy();
		expect( addBoxToCart ).not.toHaveBeenCalled();
	} );

	it( 'explains an empty preview, and shows shoppers nothing', () => {
		const empty = payload( { anchor: 0 }, [] );
		const { container, unmount } = view( empty, { preview: true } );
		expect(
			screen.getByText(
				'Add an in-stock product to your store to preview this. The suggestions show on its product page.'
			)
		).toBeTruthy();
		unmount();
		const live = view( payload( { anchor: 0 }, [] ) );
		expect( live.container.querySelector( '.mmbb-fbt' ) ).toBeNull();
		expect( container.textContent ).toBe( '' );
	} );

	it( 'leaves other types on their own view', () => {
		const data = payload();
		data.config.type = 'tiered';
		const { container } = view( data );
		expect( container.querySelector( '.mmbb-fbt' ) ).toBeNull();
		expect( container.querySelector( '.mmbb-builder__grid' ) ).toBeTruthy();
	} );
} );
