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

const size = ( qty ) => ( {
	qty,
	discount_type: 'percent',
	value: 20,
	tag: '',
} );

const payload = ( type = 'tiered' ) => ( {
	id: 5,
	title: 'Holiday box',
	status: 'active',
	preview: false,
	config: {
		type,
		box: {
			capacity: 3,
			min_items: 2,
			allow_duplicates: true,
			max_per_product: 3,
			hide_sold_out: false,
		},
		tiers:
			type === 'tiered'
				? [ { qty: 2, discount_type: 'percent', value: 10 } ]
				: [],
		sizes: type === 'fixed' ? [ size( 2 ), size( 3 ) ] : [],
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
			flow: 'steps',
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

const giftPayload = ( note = {} ) => {
	const data = payload( 'fixed' );
	data.config.extras = {
		gift_message: true,
		gift_wrap: { enabled: false, fee: 0 },
		gift_note: { names: true, hide_prices: true, ...note },
	};
	return data;
};

const addButtons = () =>
	screen.getAllByRole( 'button', { name: /^add .+ to box$/i } );
const button = ( name ) => screen.getByRole( 'button', { name } );
const stepLabels = ( container ) =>
	Array.from( container.querySelectorAll( '.mmbb-step__label' ) ).map(
		( node ) => node.textContent
	);

beforeEach( () => {
	window.sessionStorage.clear();
	addBoxToCart.mockReset();
} );

it( 'keeps the page layout when the flow is page', () => {
	const data = payload();
	data.config.design.flow = 'page';
	const { container } = render( <Builder payload={ data } /> );
	expect( container.querySelector( '.mmbb-flow' ) ).toBeNull();
	expect(
		screen.getByRole( 'button', { name: /add .* more/i } )
	).toBeTruthy();
} );

it( 'walks a box size campaign through size, fill, note and review', async () => {
	addBoxToCart.mockResolvedValue( { ok: true, cartUrl: '/cart/' } );
	const navigate = jest.fn();
	const { container } = render(
		<Builder payload={ giftPayload() } navigate={ navigate } />
	);

	expect( stepLabels( container ) ).toEqual( [
		'Box size',
		'Fill your box',
		'Gift note',
		'Review',
	] );
	expect( screen.getByText( 'Pick a box size' ) ).toBeTruthy();
	fireEvent.click( button( 'Next: Fill your box' ) );

	// Fill: the panel button waits for a full box.
	expect(
		screen.getByRole( 'heading', { name: 'Fill your box' } )
	).toBeTruthy();
	expect( button( /add 2 more to continue/i ).disabled ).toBe( true );
	fireEvent.click( addButtons()[ 0 ] );
	fireEvent.click( addButtons()[ 0 ] );
	expect( button( 'Next: Gift note' ).disabled ).toBe( false );
	fireEvent.click( button( 'Next: Gift note' ) );

	// Note: To and From, a live card and the packing slip option on by default.
	expect( document.activeElement.textContent ).toBe(
		'Add a note to your gift'
	);
	expect(
		screen.getByText( 'Your note shows here as you type.' )
	).toBeTruthy();
	fireEvent.change( screen.getByLabelText( 'To' ), {
		target: { value: 'Ann' },
	} );
	fireEvent.change( screen.getByLabelText( 'From' ), {
		target: { value: 'Ben' },
	} );
	fireEvent.change( screen.getByLabelText( 'Message' ), {
		target: { value: 'Enjoy' },
	} );
	expect( screen.getByText( 'Dear Ann,' ) ).toBeTruthy();
	expect( screen.getByText( 'With love, Ben' ) ).toBeTruthy();
	expect( screen.getByText( 'Enjoy', { selector: 'p' } ) ).toBeTruthy();
	expect( screen.getByText( '195 characters left' ) ).toBeTruthy();
	const hide = screen.getByLabelText( 'Hide prices on the packing slip' );
	expect( hide.checked ).toBe( true );
	fireEvent.click( button( 'Review box' ) );

	// Review: the summary, the discounted price and the add button.
	expect( screen.getByText( 'Prices hidden' ) ).toBeTruthy();
	expect( screen.getByText( 'Ann' ) ).toBeTruthy();
	expect(
		container.querySelector( '.mmbb-price__old' ).textContent
	).toContain( '$10.00' );
	expect(
		container.querySelector( '.mmbb-price__now' ).textContent
	).toContain( '$8.00' );
	fireEvent.click( button( 'Add box to cart' ) );
	await waitFor( () => expect( navigate ).toHaveBeenCalledWith( '/cart/' ) );
	const sent = addBoxToCart.mock.calls[ 0 ][ 0 ];
	expect( sent.size ).toBe( 2 );
	expect( sent.gift ).toMatchObject( {
		to: 'Ann',
		from: 'Ben',
		message: 'Enjoy',
		hide_prices: true,
	} );
} );

it( 'asks for To and From only when the campaign wants names', () => {
	render( <Builder payload={ giftPayload( { names: false } ) } /> );
	fireEvent.click( button( 'Next: Fill your box' ) );
	fireEvent.click( addButtons()[ 0 ] );
	fireEvent.click( addButtons()[ 0 ] );
	fireEvent.click( button( 'Next: Gift note' ) );
	expect( screen.queryByLabelText( 'To' ) ).toBeNull();
	expect( screen.queryByLabelText( 'From' ) ).toBeNull();
	expect( screen.getByLabelText( 'Message' ) ).toBeTruthy();
} );

it( 'sends prices on the slip when the shopper unticks the option', async () => {
	addBoxToCart.mockResolvedValue( { ok: true, cartUrl: '/cart/' } );
	render( <Builder payload={ giftPayload() } navigate={ jest.fn() } /> );
	fireEvent.click( button( 'Next: Fill your box' ) );
	fireEvent.click( addButtons()[ 0 ] );
	fireEvent.click( addButtons()[ 0 ] );
	fireEvent.click( button( 'Next: Gift note' ) );
	fireEvent.click(
		screen.getByLabelText( 'Hide prices on the packing slip' )
	);
	fireEvent.click( button( 'Review box' ) );
	expect( screen.queryByText( 'Prices hidden' ) ).toBeNull();
	fireEvent.click( button( 'Add box to cart' ) );
	await waitFor( () => expect( addBoxToCart ).toHaveBeenCalled() );
	expect( addBoxToCart.mock.calls[ 0 ][ 0 ].gift.hide_prices ).toBe( false );
} );

it( 'has only Fill and Review for a tiered box with no gift options', async () => {
	addBoxToCart.mockResolvedValue( { ok: true, cartUrl: '/cart/' } );
	const navigate = jest.fn();
	const { container } = render(
		<Builder payload={ payload() } navigate={ navigate } />
	);
	expect( stepLabels( container ) ).toEqual( [ 'Fill your box', 'Review' ] );
	fireEvent.click( addButtons()[ 0 ] );
	fireEvent.click( addButtons()[ 0 ] );
	fireEvent.click( button( 'Next: Review' ) );
	expect( screen.queryByLabelText( 'To' ) ).toBeNull();
	fireEvent.click( button( 'Add box to cart' ) );
	await waitFor( () => expect( navigate ).toHaveBeenCalledWith( '/cart/' ) );
} );

it( 'goes back through a finished step and keeps later steps shut until reached', () => {
	render( <Builder payload={ payload() } /> );
	// Review is not reached yet, so it is no button.
	expect(
		screen.queryByRole( 'button', { name: /^\d+ review$/i } )
	).toBeNull();
	fireEvent.click( addButtons()[ 0 ] );
	fireEvent.click( addButtons()[ 0 ] );
	fireEvent.click( button( 'Next: Review' ) );
	expect(
		screen.getByRole( 'heading', { name: 'Review your box' } )
	).toBeTruthy();

	fireEvent.click( button( /fill your box/i ) );
	expect(
		screen.getByRole( 'heading', { name: 'Fill your box' } )
	).toBeTruthy();
	// Picks are kept, and Review can be reached again.
	expect( button( 'Next: Review' ).disabled ).toBe( false );
	fireEvent.click( button( /^\d+ review$/i ) );
	expect(
		screen.getByRole( 'heading', { name: 'Review your box' } )
	).toBeTruthy();
} );

it( 'goes back to filling when a bigger box leaves the box short', () => {
	render( <Builder payload={ giftPayload() } /> );
	fireEvent.click( button( 'Next: Fill your box' ) );
	fireEvent.click( addButtons()[ 0 ] );
	fireEvent.click( addButtons()[ 0 ] );
	fireEvent.click( button( 'Next: Gift note' ) );
	fireEvent.click( button( 'Review box' ) );

	fireEvent.click( button( 'Edit box size' ) );
	fireEvent.click( screen.getAllByRole( 'radio' )[ 1 ] );
	// Review stays shut while the box is short.
	expect(
		screen.queryByRole( 'button', { name: /^\d+ review$/i } )
	).toBeNull();
	fireEvent.click( button( 'Next: Fill your box' ) );
	expect( button( /add 1 more to continue/i ).disabled ).toBe( true );
} );

it( 'starts on review when a box is edited from the cart', () => {
	const data = payload();
	data.edit = {
		key: 'abc',
		size: 0,
		items: [
			{ id: 1, qty: 2 },
			{ id: 2, qty: 1 },
		],
		gift: { enabled: false, message: '' },
	};
	render( <Builder payload={ data } /> );
	expect(
		screen.getByRole( 'heading', { name: 'Review your box' } )
	).toBeTruthy();
	expect( button( 'Update your box' ) ).toBeTruthy();
} );

it( 'shows add to cart as shoppers see it in the editor preview, and adds nothing', () => {
	render( <Builder payload={ payload() } preview /> );
	fireEvent.click( addButtons()[ 0 ] );
	fireEvent.click( addButtons()[ 0 ] );
	fireEvent.click( button( 'Next: Review' ) );
	expect( button( 'Add box to cart' ).disabled ).toBe( false );
	fireEvent.click( button( 'Add box to cart' ) );
	expect( addBoxToCart ).not.toHaveBeenCalled();
	expect(
		screen.getByText( 'Add to cart is turned off in the editor.' )
	).toBeTruthy();
} );
