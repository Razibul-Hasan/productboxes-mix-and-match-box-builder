import {
	act,
	fireEvent,
	render,
	screen,
	waitFor,
	within,
} from '@testing-library/react';
import App from '../../../src/admin/App';
import * as api from '../../../src/admin/api';
import { frameLayout } from '../../../src/admin/editor/PreviewStage';

jest.mock( '../../../src/admin/api', () => ( {
	getCampaign: jest.fn(),
	saveCampaign: jest.fn(),
	publishCampaign: jest.fn(),
	previewCampaign: jest.fn(),
	getProducts: jest.fn(),
	getTerms: jest.fn(),
	getPages: jest.fn(),
	getSetup: jest.fn(),
	markTestDone: jest.fn(),
	getCampaigns: jest.fn(),
	createCampaign: jest.fn(),
	bulkCampaigns: jest.fn(),
	getStats: jest.fn(),
} ) );

const EDIT_URL =
	'http://localhost/wp-admin/admin.php?page=mmbb-campaigns&action=edit&id=5';

const baseConfig = () => ( {
	type: 'tiered',
	box: {
		capacity: 12,
		min_items: 4,
		allow_duplicates: true,
		max_per_product: 12,
		hide_sold_out: false,
	},
	tiers: [
		{ qty: 4, discount_type: 'percent', value: 10 },
		{ qty: 12, discount_type: 'percent', value: 25 },
	],
	sizes: [],
	bundle: { qty: 3, price: 18 },
	products: {
		source: 'manual',
		ids: [ 11 ],
		term_ids: [],
		order: 'manual',
		caps: {},
	},
	schedule: { start: null, end: null, countdown_days: 0 },
	extras: {
		gift_message: false,
		gift_wrap: { enabled: false, fee: 0 },
		free_gift: { enabled: false, product_id: 0, min_items: 12 },
	},
	design: {
		layout: 'both',
		columns: 0,
		headline: '',
		intro: '',
		sticker: '',
		cta_label: '',
		show_hero: true,
		show_ladder: true,
		show_stickers: true,
		accent: 'max',
		theme: 'light',
	},
	placement: { page_id: 0 },
	container_product_id: 0,
} );

const campaign = ( overrides = {}, configOverrides = {} ) => ( {
	id: 5,
	title: 'Holiday box',
	status: 'draft',
	post_status: 'draft',
	paused: false,
	type: 'tiered',
	config: { ...baseConfig(), ...configOverrides },
	placement: {
		page_id: 0,
		page_title: '',
		page_url: '',
		method: 'none',
		shortcode: '[mmbb_box id="5"]',
	},
	edit_url: EDIT_URL,
	preview_url: 'http://localhost/?mmbb_preview=5&_wpnonce=abc123',
	created: '2026-10-19T10:00:00+00:00',
	modified: '2026-10-19T10:30:00+00:00',
	...overrides,
} );

const product = {
	id: 11,
	name: 'Brown Butter Chip',
	sku: 'BBC',
	price: 450,
	stock_status: 'instock',
	stock_quantity: null,
	image: null,
};

function open( step ) {
	window.history.replaceState( null, '', EDIT_URL + '&step=' + step );
	window.mmbbAdmin = {
		page: 'campaigns',
		urls: {
			dashboard: 'http://localhost/wp-admin/admin.php?page=mmbb',
			campaigns:
				'http://localhost/wp-admin/admin.php?page=mmbb-campaigns',
			analytics:
				'http://localhost/wp-admin/admin.php?page=mmbb-analytics',
			settings: 'http://localhost/wp-admin/admin.php?page=mmbb-settings',
			newCampaign:
				'http://localhost/wp-admin/admin.php?page=mmbb-campaigns&action=new',
		},
		templates: [],
		money: {
			symbol: '$',
			position: 'left',
			decimals: 2,
			decimalSeparator: '.',
			thousandSeparator: ',',
		},
		storeUrl: 'http://localhost/',
		timezone: 'UTC',
		locale: 'en-US',
	};
	return render( <App page="campaigns" /> );
}

async function choosePage() {
	// A box with no page yet starts on "Create a new page".
	fireEvent.click(
		await screen.findByRole( 'radio', { name: /Add to a page I have/ } )
	);
	const select = await screen.findByLabelText( 'Page' );
	await screen.findByRole( 'option', { name: 'Shop' } );
	fireEvent.change( select, { target: { value: '22' } } );
}

// jsdom has no layout. ToggleGroupControl watches its size; the stub never fires.
beforeAll( () => {
	window.ResizeObserver = class {
		observe() {}
		unobserve() {}
		disconnect() {}
	};
} );

beforeEach( () => {
	jest.clearAllMocks();
	window.scrollTo = jest.fn();
	api.getCampaign.mockResolvedValue( campaign() );
	api.getProducts.mockResolvedValue( [ product ] );
	api.getTerms.mockResolvedValue( [] );
	api.getPages.mockResolvedValue( [
		{
			id: 22,
			title: 'Shop',
			status: 'publish',
			link: 'http://localhost/shop/',
			edit_link: '',
			has_builder: false,
		},
	] );
	api.getSetup.mockResolvedValue( { test_order: false } );
	api.markTestDone.mockResolvedValue( {} );
	api.saveCampaign.mockImplementation( ( id, payload ) =>
		Promise.resolve( campaign( { title: payload.title }, payload.config ) )
	);
} );

afterEach( () => {
	jest.useRealTimers();
} );

// The box name sits at the top of the side panel on every step.
const nameField = () => screen.findByLabelText( 'Box name' );
// Picks a button of a segmented control. Its tooltip updates state a moment later.
const chooseOption = ( name ) =>
	act( async () => {
		fireEvent.click( screen.getByRole( 'radio', { name } ) );
	} );

const PREVIEW_ORIGIN = 'http://localhost';

function frame( container ) {
	return container.querySelector( 'iframe.mmbb-ed__iframe' );
}

// What the iframe says once its page is up.
function sayReady( iframe, origin = PREVIEW_ORIGIN ) {
	act( () => {
		window.dispatchEvent(
			new MessageEvent( 'message', {
				data: { type: 'mmbb:preview:ready' },
				origin,
				source: iframe.contentWindow,
			} )
		);
	} );
}

describe( 'box editor', () => {
	beforeEach( () => {
		window.localStorage.clear();
		api.previewCampaign.mockImplementation( ( id, draft ) =>
			Promise.resolve( {
				id,
				title: draft.title,
				config: { type: draft.config.type },
				products: [],
			} )
		);
	} );

	it( 'opens full screen on the step named in the address, mapping the 1.0 names', async () => {
		const { container } = open( 'basics' );
		expect( ( await nameField() ).value ).toBe( 'Holiday box' );
		expect( api.getCampaign ).toHaveBeenCalledWith( 5 );
		expect(
			screen.getByRole( 'link', { name: 'Back to boxes' } ).href
		).toBe( 'http://localhost/wp-admin/admin.php?page=mmbb-campaigns' );
		expect(
			screen
				.getByRole( 'button', { name: /Look/ } )
				.getAttribute( 'aria-current' )
		).toBe( 'step' );
		expect( screen.getByRole( 'button', { name: 'Undo' } ) ).toHaveProperty(
			'disabled',
			false
		);
		expect(
			screen
				.getByRole( 'button', { name: 'Undo' } )
				.getAttribute( 'aria-disabled' )
		).toBe( 'true' );
		expect( frame( container ).getAttribute( 'src' ) ).toBe(
			campaign().preview_url
		);
		expect( screen.getByRole( 'button', { name: 'Saved' } ) ).toBeTruthy();
	} );

	it( 'undoes and redoes edits from the header', async () => {
		open( 'design' );
		const field = await nameField();
		fireEvent.change( field, { target: { value: 'Summer box' } } );
		expect(
			screen.getByRole( 'button', { name: 'Save draft' } )
		).toBeTruthy();

		fireEvent.click( screen.getByRole( 'button', { name: 'Undo' } ) );
		expect( ( await nameField() ).value ).toBe( 'Holiday box' );
		expect( screen.getByRole( 'button', { name: 'Saved' } ) ).toBeTruthy();

		fireEvent.click( screen.getByRole( 'button', { name: 'Redo' } ) );
		expect( ( await nameField() ).value ).toBe( 'Summer box' );
	} );

	it( 'Save draft sends a PUT, takes the server copy and says Saved', async () => {
		open( 'design' );
		fireEvent.change( await nameField(), {
			target: { value: 'Summer box' },
		} );
		fireEvent.click( screen.getByRole( 'button', { name: 'Save draft' } ) );
		await waitFor( () => expect( api.saveCampaign ).toHaveBeenCalled() );
		const [ id, payload, options ] = api.saveCampaign.mock.calls[ 0 ];
		expect( id ).toBe( 5 );
		expect( payload.title ).toBe( 'Summer box' );
		expect( payload.config.type ).toBe( 'tiered' );
		expect( options ).toEqual( { autosave: false } );
		await waitFor( () =>
			expect(
				document.querySelector( '.components-snackbar' ).textContent
			).toBe( 'Saved' )
		);
		await waitFor( () =>
			expect(
				screen.getByRole( 'button', { name: 'Saved' } )
			).toBeTruthy()
		);
	} );

	it( 'autosaves with a PATCH after 30 seconds of unsaved edits, and not before', async () => {
		jest.useFakeTimers();
		open( 'design' );
		const field = await nameField();
		fireEvent.change( field, { target: { value: 'Summer box' } } );

		await act( async () => {
			jest.advanceTimersByTime( 29000 );
		} );
		expect( api.saveCampaign ).not.toHaveBeenCalled();

		await act( async () => {
			jest.advanceTimersByTime( 2000 );
		} );
		expect( api.saveCampaign ).toHaveBeenCalledTimes( 1 );
		expect( api.saveCampaign.mock.calls[ 0 ][ 2 ] ).toEqual( {
			autosave: true,
		} );

		// Nothing is unsaved now, so the next tick sends nothing.
		await act( async () => {
			jest.advanceTimersByTime( 31000 );
		} );
		expect( api.saveCampaign ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'warns before leaving with unsaved changes, and only then', async () => {
		open( 'design' );
		const field = await nameField();
		const event = new Event( 'beforeunload', { cancelable: true } );
		window.dispatchEvent( event );
		expect( event.defaultPrevented ).toBe( false );

		fireEvent.change( field, { target: { value: 'Summer box' } } );
		const dirtyEvent = new Event( 'beforeunload', { cancelable: true } );
		window.dispatchEvent( dirtyEvent );
		expect( dirtyEvent.defaultPrevented ).toBe( true );
	} );

	it( 'restores an unsaved draft after a reload', async () => {
		jest.useFakeTimers();
		const first = open( 'design' );
		fireEvent.change( await nameField(), {
			target: { value: 'Kept box' },
		} );
		await act( async () => {
			jest.advanceTimersByTime( 400 );
		} );
		const stored = JSON.parse(
			window.localStorage.getItem( 'mmbb:editor:5' )
		);
		expect( stored.draft.title ).toBe( 'Kept box' );
		expect( stored.base ).toBe( campaign().modified );
		first.unmount();
		jest.useRealTimers();

		open( 'design' );
		await waitFor( async () =>
			expect( ( await nameField() ).value ).toBe( 'Kept box' )
		);
		expect(
			await screen.findAllByText( 'Your unsaved changes were restored.' )
		).not.toHaveLength( 0 );
		expect(
			screen.getByRole( 'button', { name: 'Save draft' } )
		).toBeTruthy();
	} );

	it( 'blocks Continue while the step has errors and shows them inline', async () => {
		api.getCampaign.mockResolvedValue(
			campaign(
				{},
				{
					products: { ...baseConfig().products, ids: [] },
				}
			)
		);
		open( 'products' );
		await screen.findByText( 'Add products' );
		fireEvent.click(
			screen.getByRole( 'button', { name: 'Next: Discount' } )
		);
		expect(
			await screen.findAllByText( 'Pick at least one product.' )
		).not.toHaveLength( 0 );
		expect( screen.queryByText( 'Discount tiers' ) ).toBeNull();
	} );

	it( 'moves on when the step is valid, and the header marks it done', async () => {
		open( 'products' );
		await screen.findByText( 'Add products' );
		fireEvent.click(
			screen.getByRole( 'button', { name: 'Next: Discount' } )
		);
		expect( await screen.findByText( 'Discount tiers' ) ).toBeTruthy();
		expect( window.location.search ).toContain( 'step=discounts' );
		// The schedule moved here from Basics.
		expect( screen.getByText( 'Schedule: always on' ) ).toBeTruthy();
		const done = screen.getByRole( 'button', { name: 'Products' } );
		expect( done.getAttribute( 'aria-current' ) ).toBeNull();
		expect( done.querySelector( 'svg' ) ).toBeTruthy();
	} );

	it( 'shows tier errors inline once Continue is tried', async () => {
		api.getCampaign.mockResolvedValue(
			campaign(
				{},
				{
					tiers: [
						{ qty: 6, discount_type: 'percent', value: 10 },
						{ qty: 6, discount_type: 'percent', value: 20 },
					],
				}
			)
		);
		open( 'rules' );
		await screen.findByText( 'Discount tiers' );
		fireEvent.click( screen.getByRole( 'button', { name: 'Next: Look' } ) );
		expect(
			await screen.findByText( 'Needs more items than the row above.' )
		).toBeTruthy();
	} );

	const curatedConfig = ( overrides = {} ) => ( {
		type: 'curated',
		curated: { discount_type: 'percent', value: 10, required: [] },
		products: { ...baseConfig().products, ids: [ 11, 12 ] },
		...overrides,
	} );

	it( 'shows the full set discount, and no box size or tier fields, for a curated set', async () => {
		api.getCampaign.mockResolvedValue( campaign( {}, curatedConfig() ) );
		open( 'rules' );
		expect( await screen.findByText( 'Full set discount' ) ).toBeTruthy();
		expect(
			screen.getByText(
				'Shoppers get this only when they take every item.'
			)
		).toBeTruthy();
		expect( screen.getByLabelText( 'Discount' ).value ).toBe( '10' );
		expect( screen.queryByText( 'Discount tiers' ) ).toBeNull();
		expect( screen.queryByText( 'Box holds up to' ) ).toBeNull();
		expect(
			screen.queryByText( 'Allow the same product twice' )
		).toBeNull();
		// Switching the box type is rare, so its panel sits last and starts closed.
		fireEvent.click(
			screen.getByRole( 'button', { name: 'Box type: Product bundle' } )
		);
		expect(
			screen.getByRole( 'radio', { name: 'Product bundle' } ).checked
		).toBe( true );
	} );

	it( 'asks for a discount above zero on a curated set', async () => {
		api.getCampaign.mockResolvedValue(
			campaign(
				{},
				curatedConfig( {
					curated: {
						discount_type: 'percent',
						value: 0,
						required: [],
					},
				} )
			)
		);
		open( 'rules' );
		await screen.findByText( 'Full set discount' );
		fireEvent.click( screen.getByRole( 'button', { name: 'Next: Look' } ) );
		expect(
			await screen.findByText(
				'Set a discount above zero for the full set.'
			)
		).toBeTruthy();
	} );

	it( 'marks curated items as required and has no source choice or per-product cap', async () => {
		api.getCampaign.mockResolvedValue( campaign( {}, curatedConfig() ) );
		open( 'products' );
		await screen.findByText( 'Add products' );
		expect( screen.queryByText( 'Choose products by' ) ).toBeNull();
		expect(
			screen.getByText(
				'A curated set uses the products you pick by hand.'
			)
		).toBeTruthy();
		fireEvent.click( screen.getByRole( 'radio', { name: 'Picked (2)' } ) );
		const required = await screen.findByRole( 'checkbox', {
			name: 'Required: Brown Butter Chip',
		} );
		expect( required.checked ).toBe( false );
		fireEvent.click( required );
		expect( required.checked ).toBe( true );
		expect(
			screen.getByText( /Required items can’t be switched off/ )
		).toBeTruthy();
		expect( screen.queryByText( 'Max per box' ) ).toBeNull();
		// Taking the item out of the set also takes it off the required list.
		fireEvent.click(
			screen.getByRole( 'button', { name: 'Remove Brown Butter Chip' } )
		);
		await waitFor( () =>
			expect(
				screen.queryByRole( 'checkbox', {
					name: 'Required: Brown Butter Chip',
				} )
			).toBeNull()
		);
	} );

	it( 'writes the shopping flow to the design, and hides it for a curated set', async () => {
		open( 'design' );
		await nameField();
		await chooseOption( 'Template' );
		expect( screen.getByText( 'Shopping flow' ) ).toBeTruthy();
		expect(
			screen.getByText(
				'Step by step shows the box size, items, gift note and review one at a time. Good for gift boxes.'
			)
		).toBeTruthy();
		await chooseOption( 'Step by step' );
		await chooseOption( 'Content' );
		await screen.findByLabelText( 'Box name' );
		await chooseOption( 'Template' );
		expect(
			screen.getByRole( 'radio', { name: 'Step by step' } ).checked
		).toBe( true );
	} );

	it( 'has no shopping flow choice for a curated set', async () => {
		api.getCampaign.mockResolvedValue( campaign( {}, curatedConfig() ) );
		open( 'design' );
		await nameField();
		await chooseOption( 'Template' );
		expect( screen.getByText( /^Next, open Style/ ) ).toBeTruthy();
		expect( screen.queryByText( 'Shopping flow' ) ).toBeNull();
	} );

	it( 'hides the gift note names and no-prices slip in the one page flow, which never asks for them', async () => {
		open( 'rules' );
		fireEvent.click(
			await screen.findByRole( 'button', { name: 'Extras: none on' } )
		);
		await screen.findByText( 'Gift wrap' );
		fireEvent.click( screen.getByLabelText( 'Gift message' ) );
		expect(
			screen.queryByLabelText( 'Ask who it’s to and from' )
		).toBeNull();
		expect(
			screen.queryByLabelText( 'Offer a packing slip without prices' )
		).toBeNull();
	} );

	it( 'asks for gift note names only with the gift message, and offers no-prices on its own', async () => {
		api.getCampaign.mockResolvedValue(
			campaign(
				{},
				{ design: { ...baseConfig().design, flow: 'steps' } }
			)
		);
		open( 'rules' );
		const names = 'Ask who it’s to and from';
		const prices = 'Offer a packing slip without prices';
		fireEvent.click(
			await screen.findByRole( 'button', { name: 'Extras: none on' } )
		);
		await screen.findByText( 'Gift wrap' );
		expect( screen.queryByLabelText( names ) ).toBeNull();
		expect( screen.getByLabelText( prices ).checked ).toBe( false );

		fireEvent.click( screen.getByLabelText( prices ) );
		expect( screen.getByLabelText( prices ).checked ).toBe( true );

		fireEvent.click( screen.getByLabelText( 'Gift message' ) );
		const toggle = screen.getByLabelText( names );
		expect( toggle.checked ).toBe( false );
		expect(
			screen.getByText( 'Shoppers add To and From names to the card.' )
		).toBeTruthy();
		fireEvent.click( toggle );
		expect( screen.getByLabelText( names ).checked ).toBe( true );
	} );

	const fbtConfig = ( fbt = {}, overrides = {} ) => ( {
		type: 'fbt',
		fbt: {
			anchors: [],
			source: 'auto',
			ids: [],
			max: 3,
			position: 'after',
			title: '',
			...fbt,
		},
		tiers: [
			{ qty: 2, discount_type: 'percent', value: 5 },
			{ qty: 3, discount_type: 'percent', value: 10 },
			{ qty: 4, discount_type: 'percent', value: 15 },
		],
		...overrides,
	} );
	const simple = { ...product, type: 'simple' };
	const variable = {
		...product,
		id: 12,
		name: 'Pick a Size',
		type: 'variable',
	};

	const saveDraft = async () => {
		fireEvent.click( screen.getByRole( 'button', { name: 'Save draft' } ) );
		await waitFor( () => expect( api.saveCampaign ).toHaveBeenCalled() );
		return api.saveCampaign.mock.calls[ 0 ][ 1 ].config;
	};

	it( 'names the first step Suggestions for a product page block', async () => {
		api.getCampaign.mockResolvedValue( campaign( {}, fbtConfig() ) );
		open( 'products' );
		expect( await screen.findByText( 'Choose suggestions' ) ).toBeTruthy();
		expect(
			screen.getByRole( 'button', { name: /Suggestions/ } )
		).toBeTruthy();
		expect(
			screen.queryByRole( 'button', { name: /Products/ } )
		).toBeNull();
	} );

	it( 'has the block, tier and coupon rules, and no box size, steps or extras, for a product page block', async () => {
		api.getCampaign.mockResolvedValue( campaign( {}, fbtConfig() ) );
		open( 'rules' );
		expect( await screen.findByText( 'Block settings' ) ).toBeTruthy();
		expect(
			screen.getByText( 'Count includes the product on the page.' )
		).toBeTruthy();
		expect( screen.getAllByText( 'When they buy' ) ).toHaveLength( 3 );
		expect( screen.getByLabelText( 'Most suggestions' ).value ).toBe( '3' );
		expect(
			screen.getByLabelText( 'Block title' ).getAttribute( 'placeholder' )
		).toBe( 'Frequently bought together' );
		expect( screen.getByLabelText( 'Block title' ).maxLength ).toBe( 80 );
		expect( screen.queryByText( /^Box type/ ) ).toBeNull();
		expect( screen.queryByText( /^Box rules/ ) ).toBeNull();
		expect( screen.queryByText( 'Box holds up to' ) ).toBeNull();
		expect( screen.queryByText( /^Extras/ ) ).toBeNull();
		expect( screen.queryByText( 'Gift wrap' ) ).toBeNull();
	} );

	it( 'writes the most suggestions and the block title to the config', async () => {
		api.getCampaign.mockResolvedValue( campaign( {}, fbtConfig() ) );
		open( 'rules' );
		fireEvent.change( await screen.findByLabelText( 'Most suggestions' ), {
			target: { value: '4' },
		} );
		fireEvent.change( screen.getByLabelText( 'Block title' ), {
			target: { value: 'Complete the look' },
		} );
		const config = await saveDraft();
		expect( config.fbt.max ).toBe( 4 );
		expect( config.fbt.title ).toBe( 'Complete the look' );
		expect( config.fbt.anchors ).toEqual( [] );
	} );

	it( 'stops a tier above what the block offers', async () => {
		api.getCampaign.mockResolvedValue(
			campaign( {}, fbtConfig( { max: 2 } ) )
		);
		open( 'rules' );
		await screen.findByText( 'Block settings' );
		fireEvent.click( screen.getByRole( 'button', { name: 'Next: Look' } ) );
		expect(
			await screen.findAllByText( 'Can’t be more than the block offers.' )
		).toBeTruthy();
	} );

	it( 'has no shopping flow choice for a product page block', async () => {
		api.getCampaign.mockResolvedValue( campaign( {}, fbtConfig() ) );
		open( 'design' );
		await nameField();
		await chooseOption( 'Template' );
		expect( screen.getByText( /^Next, open Style/ ) ).toBeTruthy();
		expect( screen.queryByText( 'Shopping flow' ) ).toBeNull();
	} );

	it( 'suggests automatically by default and lets the owner pick products by hand', async () => {
		api.getCampaign.mockResolvedValue( campaign( {}, fbtConfig() ) );
		api.getProducts.mockResolvedValue( [ simple ] );
		open( 'products' );
		const auto = await screen.findByRole( 'radio', {
			name: /Automatic — cross-sells, then upsells, then the same category/,
		} );
		expect( auto.checked ).toBe( true );
		expect(
			screen.getAllByText( 'Sold-out products are never suggested.' )[ 0 ]
		).toBeTruthy();
		expect( screen.queryByText( 'Choose products by' ) ).toBeNull();
		expect( screen.queryByText( 'Add products' ) ).toBeNull();
		expect( screen.queryByText( 'Suggested products' ) ).toBeNull();

		fireEvent.click(
			screen.getByRole( 'radio', { name: 'Pick products' } )
		);
		expect( await screen.findByText( 'Suggested products' ) ).toBeTruthy();
		fireEvent.click(
			await screen.findByRole( 'checkbox', {
				name: 'Add Brown Butter Chip',
			} )
		);
		expect(
			await screen.findByRole( 'button', {
				name: 'Remove Brown Butter Chip',
			} )
		).toBeTruthy();
		const config = await saveDraft();
		expect( config.fbt.source ).toBe( 'manual' );
		expect( config.fbt.ids ).toEqual( [ 11 ] );
	} );

	it( 'asks for a suggested product when picking by hand and none is picked', async () => {
		api.getCampaign.mockResolvedValue(
			campaign( {}, fbtConfig( { source: 'manual' } ) )
		);
		api.getProducts.mockResolvedValue( [ simple ] );
		open( 'products' );
		await screen.findByText( 'Suggested products' );
		fireEvent.click(
			screen.getByRole( 'button', { name: 'Next: Discount' } )
		);
		expect(
			(
				await screen.findAllByText(
					'Pick the products to suggest, or let the plugin choose them for you.'
				)
			)[ 0 ]
		).toBeTruthy();
		expect(
			screen.getByRole( 'button', { name: 'Next: Discount' } )
		).toBeTruthy();
	} );

	it( 'moves on from automatic suggestions without any products picked', async () => {
		api.getCampaign.mockResolvedValue( campaign( {}, fbtConfig() ) );
		open( 'products' );
		await screen.findAllByText( 'Sold-out products are never suggested.' );
		fireEvent.click(
			screen.getByRole( 'button', { name: 'Next: Discount' } )
		);
		expect( await screen.findByText( 'Block settings' ) ).toBeTruthy();
	} );

	it( 'publishes a product page block on its picked pages without making a page', async () => {
		api.getCampaign.mockResolvedValue( campaign( {}, fbtConfig() ) );
		api.getProducts.mockResolvedValue( [ simple, variable ] );
		api.publishCampaign.mockResolvedValue(
			campaign(
				{ status: 'active', post_status: 'publish' },
				fbtConfig( { anchors: [ 11 ], position: 'before' } )
			)
		);
		open( 'publish' );
		expect(
			await screen.findByText( 'Show on these product pages' )
		).toBeTruthy();
		// Page placement does not apply, and the page list is never loaded.
		expect(
			screen.queryByText( 'Where should shoppers find it?' )
		).toBeNull();
		expect(
			screen.queryByRole( 'radio', { name: /Create a new page/ } )
		).toBeNull();
		expect( api.getPages ).not.toHaveBeenCalled();
		expect(
			screen.getByText(
				'Nothing changes on other product pages. Your theme’s normal Add to cart button stays as it is.'
			)
		).toBeTruthy();
		expect( screen.getByLabelText( 'Position' ).value ).toBe( 'after' );

		// Only simple products can be picked as pages.
		const pick = await screen.findByRole( 'checkbox', {
			name: 'Add Brown Butter Chip',
		} );
		expect(
			screen.queryByRole( 'checkbox', { name: 'Add Pick a Size' } )
		).toBeNull();
		fireEvent.change( screen.getByLabelText( 'Position' ), {
			target: { value: 'before' },
		} );
		fireEvent.click( pick );
		fireEvent.click( screen.getByRole( 'button', { name: 'Publish' } ) );

		await waitFor( () =>
			expect( api.publishCampaign ).toHaveBeenCalledWith( 5, {
				placement: 'none',
				page_id: 0,
				page_title: '',
				page_slug: '',
			} )
		);
		const saved = api.saveCampaign.mock.calls[ 0 ][ 1 ].config;
		expect( saved.fbt.anchors ).toEqual( [ 11 ] );
		expect( saved.fbt.position ).toBe( 'before' );
		expect( await screen.findByText( 'Your block is live' ) ).toBeTruthy();
	} );

	it( 'blocks publishing a product page block that has no product pages', async () => {
		api.getCampaign.mockResolvedValue( campaign( {}, fbtConfig() ) );
		api.getProducts.mockResolvedValue( [ simple ] );
		open( 'publish' );
		expect(
			(
				await screen.findAllByText(
					'Pick at least one product page to show this on.'
				)
			)[ 0 ]
		).toBeTruthy();
		const publish = screen.getByRole( 'button', { name: 'Publish' } );
		expect( publish.disabled ).toBe( true );
		fireEvent.click( publish );
		expect( api.publishCampaign ).not.toHaveBeenCalled();

		fireEvent.click(
			await screen.findByRole( 'checkbox', {
				name: 'Add Brown Butter Chip',
			} )
		);
		expect(
			within( screen.getByRole( 'dialog' ) ).queryByText(
				'Pick at least one product page to show this on.'
			)
		).toBeNull();
		expect(
			screen.getByRole( 'button', { name: 'Publish' } ).disabled
		).toBe( false );
	} );

	it( 'publishes to an existing page and shows success in the dialog', async () => {
		api.publishCampaign.mockResolvedValue(
			campaign(
				{
					status: 'active',
					post_status: 'publish',
					placement: {
						page_id: 40,
						page_title: 'Holiday box',
						page_url: 'http://localhost/holiday-box/',
						method: 'block',
						shortcode: '[mmbb_box id="5"]',
					},
				},
				{ placement: { page_id: 40 } }
			)
		);
		open( 'design' );
		await nameField();
		fireEvent.click( screen.getByRole( 'button', { name: 'Publish' } ) );
		expect( await screen.findByRole( 'dialog' ) ).toBeTruthy();
		// A box with no page yet starts on a new page, so it can go live in one click.
		expect(
			screen.getByRole( 'radio', { name: /Create a new page/ } ).checked
		).toBe( true );
		fireEvent.click(
			screen.getByRole( 'radio', { name: /Add to a page I have/ } )
		);
		// Until a page is picked, the dialog says why Publish is greyed out.
		expect( screen.getByText( 'Choose a page to publish.' ) ).toBeTruthy();
		await choosePage();
		expect( screen.queryByText( 'Choose a page to publish.' ) ).toBeNull();
		fireEvent.click( screen.getByRole( 'button', { name: 'Publish' } ) );

		await waitFor( () => expect( api.publishCampaign ).toHaveBeenCalled() );
		expect( api.publishCampaign.mock.calls[ 0 ] ).toEqual( [
			5,
			{
				placement: 'existing_page',
				page_id: 22,
				page_title: '',
				page_slug: '',
			},
		] );
		expect( await screen.findByText( 'Your box is live' ) ).toBeTruthy();
		expect(
			screen.getByRole( 'link', { name: 'Back to boxes' } )
		).toBeTruthy();
		expect(
			screen.getByRole( 'link', { name: 'View on store' } )
		).toBeTruthy();
		expect( screen.getByRole( 'dialog' ) ).toBeTruthy();
	} );

	it( 'opens the Publish dialog from step=publish and shows refused validation', async () => {
		api.publishCampaign.mockRejectedValue( {
			code: 'mmbb_invalid_config',
			message: 'Fix these before going live.',
			data: {
				status: 422,
				errors: [
					{
						path: 'tiers',
						code: 'tiers_required',
						message: 'Add at least one discount tier.',
					},
				],
			},
		} );
		open( 'publish' );
		await choosePage();
		fireEvent.click( screen.getByRole( 'button', { name: 'Publish' } ) );
		expect(
			await screen.findByText( 'Add at least one discount tier.' )
		).toBeTruthy();
		expect( screen.queryByText( 'Your box is live' ) ).toBeNull();
	} );

	it( 'creates a page and saves picked dates in the store time zone', async () => {
		api.publishCampaign.mockResolvedValue(
			campaign( {
				status: 'scheduled',
				post_status: 'publish',
				placement: {
					page_id: 41,
					page_title: 'Build a holiday box',
					page_url: 'http://localhost/build-a-holiday-box/',
					method: 'block',
					shortcode: '[mmbb_box id="5"]',
				},
			} )
		);
		open( 'publish' );
		fireEvent.click(
			await screen.findByRole( 'radio', { name: /Create a new page/ } )
		);
		fireEvent.change( screen.getByLabelText( 'Page title' ), {
			target: { value: 'Build a holiday box' },
		} );
		expect(
			screen.getByText( 'Address: /build-a-holiday-box/' )
		).toBeTruthy();
		fireEvent.click( screen.getByRole( 'radio', { name: 'Pick dates' } ) );
		fireEvent.change( screen.getByLabelText( 'Starts' ), {
			target: { value: '2026-12-01T09:00' },
		} );
		fireEvent.change( screen.getByLabelText( 'Ends' ), {
			target: { value: '2026-12-24T23:59' },
		} );
		fireEvent.click(
			screen.getByRole( 'checkbox', {
				name: 'Show a countdown in the last 3 days',
			} )
		);
		fireEvent.click(
			screen.getByRole( 'button', { name: 'Create page and publish' } )
		);

		await waitFor( () =>
			expect( api.publishCampaign ).toHaveBeenCalledWith( 5, {
				placement: 'new_page',
				page_id: 0,
				page_title: 'Build a holiday box',
				page_slug: 'build-a-holiday-box',
			} )
		);
		const saved = api.saveCampaign.mock.calls[ 0 ][ 1 ];
		expect( saved.config.schedule ).toEqual( {
			start: '2026-12-01T09:00:00Z',
			end: '2026-12-24T23:59:00Z',
			countdown_days: 3,
			countdown_end: null,
		} );
	} );

	it( 'publishes without a page and shows the frozen shortcode and block name', async () => {
		api.publishCampaign.mockResolvedValue(
			campaign( { status: 'active', post_status: 'publish' } )
		);
		open( 'publish' );
		fireEvent.click(
			await screen.findByRole( 'radio', { name: /I’ll place it myself/ } )
		);
		expect( screen.getByText( '[mmbb_box id="5"]' ) ).toBeTruthy();
		expect(
			screen.getByText( 'Or add the ProductBoxes Box Builder block.' )
		).toBeTruthy();
		fireEvent.click( screen.getByRole( 'button', { name: 'Publish' } ) );
		await waitFor( () =>
			expect( api.publishCampaign ).toHaveBeenCalledWith( 5, {
				placement: 'none',
				page_id: 0,
				page_title: '',
				page_slug: '',
			} )
		);
	} );

	it( 'saves edits made while an earlier save was running before it publishes', async () => {
		let finishFirst;
		api.saveCampaign.mockImplementationOnce(
			( id, payload ) =>
				new Promise( ( resolve ) => {
					finishFirst = () =>
						resolve(
							campaign( { title: payload.title }, payload.config )
						);
				} )
		);
		api.publishCampaign.mockImplementation( () =>
			Promise.resolve(
				campaign( {
					title: api.saveCampaign.mock.calls.at( -1 )[ 1 ].title,
					status: 'active',
					post_status: 'publish',
				} )
			)
		);
		open( 'design' );
		fireEvent.change( await nameField(), {
			target: { value: 'Summer box' },
		} );
		fireEvent.click( screen.getByRole( 'button', { name: 'Save draft' } ) );
		await waitFor( () =>
			expect( api.saveCampaign ).toHaveBeenCalledTimes( 1 )
		);
		// A second edit while the first save is still on its way.
		fireEvent.change( await nameField(), {
			target: { value: 'Winter box' },
		} );
		fireEvent.click( screen.getByRole( 'button', { name: 'Publish' } ) );
		fireEvent.click(
			await screen.findByRole( 'radio', { name: /I’ll place it myself/ } )
		);
		fireEvent.click(
			within( screen.getByRole( 'dialog' ) ).getByRole( 'button', {
				name: 'Publish',
			} )
		);
		await act( async () => {
			finishFirst();
		} );
		await waitFor( () => expect( api.publishCampaign ).toHaveBeenCalled() );
		expect( api.saveCampaign ).toHaveBeenCalledTimes( 2 );
		expect( api.saveCampaign.mock.calls[ 1 ][ 1 ].title ).toBe(
			'Winter box'
		);
		expect( api.saveCampaign.mock.invocationCallOrder[ 1 ] ).toBeLessThan(
			api.publishCampaign.mock.invocationCallOrder[ 0 ]
		);
		expect( await screen.findByText( 'Your box is live' ) ).toBeTruthy();
		expect( ( await nameField() ).value ).toBe( 'Winter box' );
	} );

	it( 'switches the preview between desktop, tablet and phone and remembers it', async () => {
		const { container } = open( 'design' );
		await nameField();
		expect( container.querySelector( '.mmbb-ed__browser' ) ).toBeNull();
		expect(
			container.querySelector( '.mmbb-ed__stage' ).dataset.device
		).toBe( 'desktop' );
		expect( frame( container ).style.width ).toBe( '1280px' );

		fireEvent.click( screen.getByRole( 'radio', { name: 'Tablet' } ) );
		expect( frame( container ).style.width ).toBe( '820px' );

		fireEvent.click( screen.getByRole( 'radio', { name: 'Phone' } ) );
		expect( container.querySelector( '.mmbb-ed__phone' ) ).toBeTruthy();
		expect( frame( container ).style.width ).toBe( '390px' );
		expect( window.localStorage.getItem( 'mmbb:editor:device' ) ).toBe(
			'mobile'
		);
	} );

	it( 'uses the whole editor stage for the desktop preview', () => {
		const layout = frameLayout( 'desktop', { width: 1170, height: 800 } );
		expect( layout.frameWidth ).toBe( 1170 );
		expect( layout.frameHeight ).toBe( 800 );
		expect( layout.width ).toBe( 1280 );
		expect( layout.scale ).toBeCloseTo( 1170 / 1280 );
	} );

	it( 'sends the draft to the iframe after it says ready, and ignores other origins', async () => {
		jest.useFakeTimers();
		const { container } = open( 'design' );
		await nameField();
		const iframe = frame( container );
		const post = jest.spyOn( iframe.contentWindow, 'postMessage' );
		expect( screen.getByText( 'Loading the preview…' ) ).toBeTruthy();

		// Another origin can't claim to be the preview.
		sayReady( iframe, 'https://evil.test' );
		expect( screen.getByText( 'Loading the preview…' ) ).toBeTruthy();

		sayReady( iframe );
		expect( screen.queryByText( 'Loading the preview…' ) ).toBeNull();
		// The page already shows the saved box, so nothing is sent yet.
		await act( async () => {
			jest.advanceTimersByTime( 200 );
		} );
		expect( api.previewCampaign ).not.toHaveBeenCalled();

		fireEvent.change( await nameField(), {
			target: { value: 'Summer box' },
		} );
		await act( async () => {
			jest.advanceTimersByTime( 200 );
		} );
		expect( api.previewCampaign ).not.toHaveBeenCalled();
		await act( async () => {
			jest.advanceTimersByTime( 100 );
		} );
		expect( api.previewCampaign ).toHaveBeenCalledTimes( 1 );
		expect( api.previewCampaign.mock.calls[ 0 ][ 1 ].title ).toBe(
			'Summer box'
		);
		await waitFor( () => expect( post ).toHaveBeenCalled() );
		const [ message, target ] = post.mock.calls[ 0 ];
		expect( target ).toBe( PREVIEW_ORIGIN );
		expect( message.type ).toBe( 'mmbb:preview:config' );
		expect( message.boxId ).toBe( 5 );
		expect( message.payload.title ).toBe( 'Summer box' );
		expect( message.config ).toEqual( { type: 'tiered' } );
	} );

	it( 'shows an error with a retry when the box cannot be loaded', async () => {
		api.getCampaign.mockRejectedValueOnce( {
			code: 'mmbb_not_found',
			message: 'Campaign not found.',
		} );
		open( 'design' );
		expect( await screen.findByText( 'Campaign not found.' ) ).toBeTruthy();
		fireEvent.click( screen.getByRole( 'button', { name: 'Try again' } ) );
		expect( ( await nameField() ).value ).toBe( 'Holiday box' );
	} );

	describe( 'step flow', () => {
		const stepNav = () =>
			within( screen.getByRole( 'navigation', { name: 'Steps' } ) );
		const navLabels = () =>
			stepNav()
				.getAllByRole( 'button' )
				.map( ( button ) => button.textContent );

		it( 'names the steps for a tiered box and shows Publish as the last stop', async () => {
			open( 'products' );
			await screen.findByText( 'Add products' );
			expect( navLabels() ).toEqual( [
				'1Products',
				'2Discount',
				'3Look',
				'4Publish',
			] );
			expect(
				screen.getByRole( 'heading', { name: 'Pick the products' } )
			).toBeTruthy();
			expect(
				screen.getByRole( 'complementary', {
					name: 'Pick the products',
				} )
			).toBeTruthy();
		} );

		it( 'names the steps for a curated set', async () => {
			api.getCampaign.mockResolvedValue(
				campaign(
					{},
					{
						type: 'curated',
						curated: {
							discount_type: 'percent',
							value: 10,
							required: [],
						},
					}
				)
			);
			open( 'products' );
			await screen.findByText( 'Add products' );
			expect( navLabels() ).toEqual( [
				'1The set',
				'2Set discount',
				'3Look',
				'4Publish',
			] );
			expect(
				screen.getByRole( 'heading', { name: 'Build the set' } )
			).toBeTruthy();
		} );

		it( 'names the steps for a Frequently bought together block, ending at Publish', async () => {
			api.getCampaign.mockResolvedValue( campaign( {}, fbtConfig() ) );
			open( 'products' );
			await screen.findByText( 'Choose suggestions' );
			expect( navLabels() ).toEqual( [
				'1Suggestions',
				'2Discount',
				'3Look',
				'4Publish',
			] );
		} );

		it( 'moves to the next step from the Next button', async () => {
			open( 'products' );
			await screen.findByText( 'Add products' );
			fireEvent.click(
				screen.getByRole( 'button', { name: 'Next: Discount' } )
			);
			expect(
				await screen.findByRole( 'heading', {
					name: 'Set the discount',
				} )
			).toBeTruthy();
			expect( window.location.search ).toContain( 'step=discounts' );
			expect(
				screen.getByRole( 'button', { name: 'Next: Look' } )
			).toBeTruthy();
			expect(
				stepNav()
					.getByRole( 'button', { name: 'Discount' } )
					.getAttribute( 'aria-current' )
			).toBe( 'step' );
		} );

		it( 'opens Publish from the last step', async () => {
			open( 'design' );
			await nameField();
			fireEvent.click(
				screen.getByRole( 'button', { name: 'Next: Publish' } )
			);
			expect(
				await screen.findByText( 'Publish Holiday box' )
			).toBeTruthy();
		} );

		it( 'opens Publish from the stepper too', async () => {
			open( 'products' );
			await screen.findByText( 'Add products' );
			fireEvent.click(
				stepNav().getByRole( 'button', { name: 'Last step: Publish' } )
			);
			expect(
				await screen.findByText( 'Publish Holiday box' )
			).toBeTruthy();
		} );

		it( 'sums up a tiered box by how much it holds, not its top tier', async () => {
			api.getCampaign.mockResolvedValue(
				campaign(
					{},
					{
						tiers: [
							{ qty: 4, discount_type: 'percent', value: 10 },
							{ qty: 6, discount_type: 'percent', value: 15 },
						],
					}
				)
			);
			open( 'products' );
			await screen.findByText( 'Add products' );
			fireEvent.click(
				stepNav().getByRole( 'button', { name: 'Last step: Publish' } )
			);
			const dialog = await screen.findByRole( 'dialog' );
			expect( dialog.textContent ).toContain( 'Up to 12 items' );
			expect( dialog.textContent ).not.toContain( 'Up to 6 items' );
		} );

		it( 'ends a Frequently bought together block at Publish', async () => {
			api.getCampaign.mockResolvedValue( campaign( {}, fbtConfig() ) );
			open( 'design' );
			await nameField();
			fireEvent.click(
				screen.getByRole( 'button', { name: 'Next: Publish' } )
			);
			expect(
				await screen.findByText( 'Show on these product pages' )
			).toBeTruthy();
		} );

		it( 'marks a visited step with a problem as needing attention', async () => {
			api.getCampaign.mockResolvedValue(
				campaign(
					{},
					{ products: { ...baseConfig().products, ids: [] } }
				)
			);
			open( 'products' );
			await screen.findByText( 'Add products' );
			fireEvent.click(
				stepNav().getByRole( 'button', { name: 'Look' } )
			);
			const flagged = await screen.findByRole( 'button', {
				name: 'Products, needs attention',
			} );
			expect( flagged.textContent ).toContain( '!' );
			expect( flagged.getAttribute( 'aria-current' ) ).toBeNull();
		} );

		it( 'lets the box be renamed from the side head on any step', async () => {
			open( 'products' );
			const name = await nameField();
			expect( name.value ).toBe( 'Holiday box' );
			fireEvent.change( name, { target: { value: 'Summer box' } } );
			fireEvent.click(
				screen.getByRole( 'button', { name: 'Save draft' } )
			);
			await waitFor( () =>
				expect( api.saveCampaign ).toHaveBeenCalled()
			);
			expect( api.saveCampaign.mock.calls[ 0 ][ 1 ].title ).toBe(
				'Summer box'
			);
		} );

		it( 'opens the Look step on its templates', async () => {
			open( 'design' );
			expect(
				( await screen.findByRole( 'radio', { name: 'Template' } ) )
					.checked
			).toBe( true );
		} );

		it( 'shows an older headline in its field and moves it when edited', async () => {
			api.getCampaign.mockResolvedValue(
				campaign(
					{},
					{
						design: {
							...baseConfig().design,
							headline: 'Any 3 for 55',
							intro: 'Three picks, one price.',
						},
					}
				)
			);
			open( 'design' );
			fireEvent.click(
				await screen.findByRole( 'radio', { name: 'Content' } )
			);
			const headline = await screen.findByLabelText( 'Headline' );
			expect( headline.value ).toBe( 'Any 3 for 55' );
			expect( screen.getByLabelText( 'Short intro' ).value ).toBe(
				'Three picks, one price.'
			);
			fireEvent.change( headline, {
				target: { value: 'Any 3 for 50' },
			} );
			fireEvent.click(
				screen.getByRole( 'button', { name: 'Save draft' } )
			);
			await waitFor( () =>
				expect( api.saveCampaign ).toHaveBeenCalled()
			);
			const { design } = api.saveCampaign.mock.calls[ 0 ][ 1 ].config;
			expect( design.headline ).toBe( '' );
			expect( design.content.headline ).toBe( 'Any 3 for 50' );
			expect( design.intro ).toBe( 'Three picks, one price.' );
		} );

		it( 'picks a template from the picture cards', async () => {
			open( 'design' );
			const night = await screen.findByRole( 'radio', { name: 'Night' } );
			fireEvent.click( night );
			expect( night.checked ).toBe( true );
			fireEvent.click(
				screen.getByRole( 'button', { name: 'Save draft' } )
			);
			await waitFor( () =>
				expect( api.saveCampaign ).toHaveBeenCalled()
			);
			expect(
				api.saveCampaign.mock.calls[ 0 ][ 1 ].config.design.template
			).toBe( 'night' );
		} );

		it( 'asks before resetting the style, and one Undo brings it back', async () => {
			api.getCampaign.mockResolvedValue(
				campaign(
					{},
					{
						design: {
							...baseConfig().design,
							colors: { accent: '#123456' },
						},
					}
				)
			);
			open( 'design' );
			fireEvent.click(
				await screen.findByRole( 'radio', { name: 'Style' } )
			);
			fireEvent.click(
				await screen.findByRole( 'button', {
					name: 'Reset style to template defaults',
				} )
			);
			// Nothing changes until the owner confirms.
			expect(
				screen.getByRole( 'button', { name: 'Saved' } )
			).toBeTruthy();
			fireEvent.click(
				screen.getByRole( 'button', { name: 'Reset style' } )
			);
			expect(
				screen.getByRole( 'button', { name: 'Save draft' } )
			).toBeTruthy();
			fireEvent.click( screen.getByRole( 'button', { name: 'Undo' } ) );
			expect(
				screen.getByRole( 'button', { name: 'Saved' } )
			).toBeTruthy();
		} );

		it( 'shows the box type and the step count in the side head', async () => {
			open( 'discounts' );
			await screen.findByText( 'Discount tiers' );
			expect(
				screen.getByText( 'Buy more, save more · Step 2 of 4' )
			).toBeTruthy();
			expect(
				screen.getByText(
					'Bigger boxes save more. Choose how many items unlock each discount.'
				)
			).toBeTruthy();
		} );

		it( 'counts what is left to fix after a blocked Next', async () => {
			api.getCampaign.mockResolvedValue(
				campaign(
					{},
					{ products: { ...baseConfig().products, ids: [] } }
				)
			);
			open( 'products' );
			await screen.findByText( 'Add products' );
			expect( screen.queryByText( /to fix on this step/ ) ).toBeNull();
			fireEvent.click(
				screen.getByRole( 'button', { name: 'Next: Discount' } )
			);
			expect(
				await screen.findByText( '1 thing to fix on this step' )
			).toBeTruthy();
		} );

		it( 'names what each closed panel holds, and explains the discount type', async () => {
			open( 'discounts' );
			await screen.findByText( 'Discount tiers' );
			expect(
				screen.getByRole( 'button', {
					name: /^Box rules: up to \d+ items, at least \d+$/,
				} )
			).toBeTruthy();
			expect(
				screen.getByRole( 'button', {
					name: 'Box type: Buy more, save more',
				} )
			).toBeTruthy();
			fireEvent.click(
				screen.getByRole( 'button', { name: 'Extras: none on' } )
			);
			fireEvent.click( await screen.findByLabelText( 'Gift wrap' ) );
			expect(
				screen.getByRole( 'button', { name: 'Extras: gift wrap' } )
			).toBeTruthy();
			fireEvent.click(
				screen.getByRole( 'radio', { name: 'Box price' } )
			);
			expect(
				screen.getByText(
					'Charge one set price for the whole box, whatever goes in it.'
				)
			).toBeTruthy();
		} );

		it( 'keeps Publish off while something needs fixing, and says so', async () => {
			api.getCampaign.mockResolvedValue(
				campaign(
					{},
					{ products: { ...baseConfig().products, ids: [] } }
				)
			);
			open( 'publish' );
			expect(
				await screen.findByText( 'Fix the things above to publish.' )
			).toBeTruthy();
			expect(
				screen.getByRole( 'button', {
					name: 'Create page and publish',
				} ).disabled
			).toBe( true );
		} );
	} );
	describe( 'settings that a box type does not use stay hidden', () => {
		const styleTab = async () =>
			fireEvent.click(
				await screen.findByRole( 'radio', { name: 'Style' } )
			);
		// The Look step opens on its templates; headline, buttons and toggles sit under Content.
		const contentTab = async () =>
			fireEvent.click(
				await screen.findByRole( 'radio', { name: 'Content' } )
			);

		it( 'shows the discount graph, sorting and the add button for a tiered box', async () => {
			open( 'design' );
			await contentTab();
			expect(
				await screen.findByLabelText( 'Show discount graph' )
			).toBeTruthy();
			expect( screen.getByLabelText( 'Show sort menu' ) ).toBeTruthy();
			expect( screen.getByLabelText( 'Add button' ) ).toBeTruthy();
			await styleTab();
			expect(
				screen.getByRole( 'button', { name: 'Box summary' } )
			).toBeTruthy();
		} );

		it( 'has no discount graph for a box without tiers', async () => {
			api.getCampaign.mockResolvedValue(
				campaign( {}, { type: 'bundle' } )
			);
			open( 'design' );
			await contentTab();
			expect(
				await screen.findByLabelText( 'Show sort menu' )
			).toBeTruthy();
			expect(
				screen.queryByLabelText( 'Show discount graph' )
			).toBeNull();
		} );

		it( 'has no grid or box summary options for a curated set', async () => {
			api.getCampaign.mockResolvedValue(
				campaign( {}, curatedConfig() )
			);
			open( 'design' );
			await contentTab();
			expect(
				await screen.findByLabelText( 'Show headline' )
			).toBeTruthy();
			expect( screen.queryByLabelText( 'Show sort menu' ) ).toBeNull();
			expect( screen.queryByLabelText( 'Add button' ) ).toBeNull();
			expect( screen.getByLabelText( 'Cart button' ) ).toBeTruthy();
			await styleTab();
			expect(
				screen.queryByRole( 'button', { name: 'Box summary' } )
			).toBeNull();
			fireEvent.click(
				screen.getByRole( 'button', { name: 'Product cards' } )
			);
			expect( screen.getByLabelText( 'Card shadow' ) ).toBeTruthy();
			expect( screen.queryByLabelText( 'Products per row' ) ).toBeNull();
			expect(
				screen.queryByLabelText( 'Show compare-at price' )
			).toBeNull();
			// The card controls still use WordPress's old control sizes.
			expect( console ).toHaveWarned();
		} );

		it( 'keeps the add-ons Look step to what the block uses', async () => {
			api.getCampaign.mockResolvedValue( campaign( {}, fbtConfig() ) );
			open( 'design' );
			await contentTab();
			expect( await screen.findByText( 'Box image' ) ).toBeTruthy();
			expect( screen.queryByLabelText( 'Show headline' ) ).toBeNull();
			expect( screen.queryByLabelText( 'Show sticker' ) ).toBeNull();
			expect( screen.queryByLabelText( 'Cart button' ) ).toBeNull();

			await styleTab();
			expect(
				screen.queryByRole( 'button', { name: 'Product cards' } )
			).toBeNull();
			expect(
				screen.queryByRole( 'button', { name: 'Box summary' } )
			).toBeNull();
			fireEvent.click(
				screen.getByRole( 'button', { name: 'Typography' } )
			);
			expect( screen.getByLabelText( 'Body font' ) ).toBeTruthy();
			expect( screen.queryByLabelText( 'Heading font' ) ).toBeNull();
			fireEvent.click(
				screen.getByRole( 'button', { name: 'Spacing and width' } )
			);
			expect( screen.queryByLabelText( 'Width' ) ).toBeNull();

			fireEvent.click(
				screen.getByRole( 'radio', { name: 'Template' } )
			);
			expect( screen.getByLabelText( 'Spotlight' ) ).toBeTruthy();
			// Every template is a small card there, so all of them are offered.
			[ 'Editorial', 'Night', 'Split screen', 'Compact card' ].forEach(
				( name ) => expect( screen.getByLabelText( name ) ).toBeTruthy()
			);
		} );

		it( 'has no countdown for add-ons, which show no timer', async () => {
			api.getCampaign.mockResolvedValue( campaign( {}, fbtConfig() ) );
			open( 'rules' );
			expect( await screen.findByText( 'Block settings' ) ).toBeTruthy();
			expect( screen.queryByLabelText( 'Countdown timer' ) ).toBeNull();
		} );
	} );
} );
