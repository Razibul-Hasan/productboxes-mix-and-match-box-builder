import {
	act,
	fireEvent,
	render,
	screen,
	waitFor,
} from '@testing-library/react';
import App from '../../../src/admin/App';
import * as api from '../../../src/admin/api';
import { pickImage } from '../../../src/admin/editor/media';

jest.mock( '../../../src/admin/api', () => ( {
	getCampaign: jest.fn(),
	saveCampaign: jest.fn(),
	publishCampaign: jest.fn(),
	previewCampaign: jest.fn(),
	previewQuiz: jest.fn(),
	getProducts: jest.fn(),
	getTerms: jest.fn(),
	getAttributes: jest.fn(),
	getAttributeTerms: jest.fn(),
	getPages: jest.fn(),
	getSetup: jest.fn(),
	markTestDone: jest.fn(),
	getCampaigns: jest.fn(),
	createCampaign: jest.fn(),
	bulkCampaigns: jest.fn(),
	getStats: jest.fn(),
} ) );

jest.mock( '../../../src/admin/editor/media', () => ( {
	pickImage: jest.fn(),
	useMediaUrl: jest.fn( () => '' ),
} ) );

const EDIT_URL =
	'http://localhost/wp-admin/admin.php?page=mmbb-campaigns&action=edit&id=5';
const ORIGIN = 'http://localhost';

const answer = ( id, label ) => ( {
	id,
	label,
	image_id: 0,
	terms: [],
	price_min: 0,
	price_max: 0,
} );

const quizConfig = ( quiz = {}, overrides = {} ) => ( {
	type: 'quiz',
	box: {
		capacity: 3,
		min_items: 1,
		allow_duplicates: false,
		max_per_product: 1,
		hide_sold_out: false,
		allow_coupons: true,
	},
	tiers: [],
	sizes: [],
	bundle: { qty: 3, price: 0 },
	products: {
		source: 'manual',
		ids: [],
		term_ids: [],
		order: 'manual',
		caps: {},
	},
	schedule: { start: null, end: null, countdown_days: 0 },
	extras: {
		gift_message: false,
		gift_wrap: { enabled: false, fee: 0 },
		free_gift: { enabled: false, product_id: 0, min_items: 3 },
	},
	design: { template: 'clean', flow: 'page' },
	quiz: {
		questions: [
			{
				id: 'q1',
				text: 'Skin?',
				answers: [ answer( 'a1', 'Dry' ), answer( 'a2', 'Oily' ) ],
			},
			{
				id: 'q2',
				text: 'Budget?',
				answers: [ answer( 'a3', 'Low' ), answer( 'a4', 'High' ) ],
			},
		],
		size: 3,
		fallback: [],
		pins: [],
		discount_type: 'percent',
		value: 10,
		intro: '',
		...quiz,
	},
	...overrides,
} );

const campaign = ( config = quizConfig() ) => ( {
	id: 5,
	title: 'Find your routine',
	status: 'draft',
	post_status: 'draft',
	paused: false,
	type: 'quiz',
	config,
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
} );

const product = {
	id: 11,
	name: 'Brown Butter Chip',
	sku: 'BBC',
	price: 450,
	stock_status: 'instock',
	stock_quantity: null,
	image: null,
	type: 'simple',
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

beforeAll( () => {
	window.ResizeObserver = class {
		observe() {}
		unobserve() {}
		disconnect() {}
	};
} );

beforeEach( () => {
	jest.clearAllMocks();
	window.localStorage.clear();
	window.scrollTo = jest.fn();
	api.getCampaign.mockResolvedValue( campaign() );
	api.getProducts.mockResolvedValue( [ product ] );
	api.getTerms.mockImplementation( ( params ) =>
		Promise.resolve(
			params.taxonomy === 'product_tag'
				? [ { id: 8, name: 'Vegan', count: 2 } ]
				: [ { id: 7, name: 'Cosmetics', count: 4 } ]
		)
	);
	api.getAttributes.mockResolvedValue( [ { id: 3, name: 'Colour' } ] );
	api.getAttributeTerms.mockResolvedValue( [ { id: 31, name: 'Red' } ] );
	api.getPages.mockResolvedValue( [] );
	api.getSetup.mockResolvedValue( { test_order: false } );
	api.markTestDone.mockResolvedValue( {} );
	api.previewCampaign.mockResolvedValue( {
		id: 5,
		config: { type: 'quiz' },
		products: [],
	} );
	api.saveCampaign.mockImplementation( ( id, payload ) =>
		Promise.resolve( {
			...campaign( payload.config ),
			title: payload.title,
		} )
	);
} );

const saveDraft = async () => {
	fireEvent.click( screen.getByRole( 'button', { name: 'Save draft' } ) );
	await waitFor( () => expect( api.saveCampaign ).toHaveBeenCalled() );
	return api.saveCampaign.mock.calls[ 0 ][ 1 ].config;
};

const quizOfSave = async () => ( await saveDraft() ).quiz;

describe( 'quiz question builder', () => {
	it( 'names the steps for a quiz', async () => {
		open( 'products' );
		await screen.findByText( 'Write your questions' );
		const nav = screen.getByRole( 'navigation', { name: 'Steps' } );
		expect(
			Array.from( nav.querySelectorAll( 'button' ) ).map(
				( button ) => button.textContent
			)
		).toEqual( [ '1Questions', '2Result', '3Look', '4Publish' ] );
		expect(
			screen.getByText( 'Product finder quiz · Step 1 of 4' )
		).toBeTruthy();
	} );

	it( 'names the first step Questions and lists each question with its answers', async () => {
		open( 'products' );
		expect(
			await screen.findByText( 'Write your questions' )
		).toBeTruthy();
		expect(
			screen.getByRole( 'button', { name: /Questions/ } )
		).toBeTruthy();
		expect( screen.getByLabelText( 'Question 1' ).value ).toBe( 'Skin?' );
		expect( screen.getByLabelText( 'Question 2' ).value ).toBe( 'Budget?' );
		expect( screen.getByLabelText( 'Answer 2 of question 1' ).value ).toBe(
			'Oily'
		);
		expect( screen.getByLabelText( 'Question 1' ).maxLength ).toBe( 160 );
		expect(
			screen.getByLabelText( 'Answer 1 of question 1' ).maxLength
		).toBe( 60 );
		// No product list, categories or tag picker for a quiz.
		expect( screen.queryByText( 'Choose products by' ) ).toBeNull();
		expect( screen.queryByText( 'Add products' ) ).toBeNull();
	} );

	it( 'writes the question and answer text to the config', async () => {
		open( 'products' );
		fireEvent.change( await screen.findByLabelText( 'Question 1' ), {
			target: { value: 'How is your skin?' },
		} );
		fireEvent.change( screen.getByLabelText( 'Answer 2 of question 2' ), {
			target: { value: 'Treat me' },
		} );
		const quiz = await quizOfSave();
		expect( quiz.questions[ 0 ].text ).toBe( 'How is your skin?' );
		expect( quiz.questions[ 1 ].answers[ 1 ].label ).toBe( 'Treat me' );
		expect( quiz.questions[ 1 ].answers[ 1 ].id ).toBe( 'a4' );
	} );

	it( 'adds a question with two answers and ids no other answer has, up to five', async () => {
		open( 'products' );
		const add = await screen.findByRole( 'button', {
			name: 'Add question',
		} );
		fireEvent.click( add );
		expect( screen.getByLabelText( 'Question 3' ).value ).toBe( '' );
		expect(
			screen.getByLabelText( 'Answer 2 of question 3' )
		).toBeTruthy();
		fireEvent.click( add );
		fireEvent.click( add );
		expect( screen.getByLabelText( 'Question 5' ) ).toBeTruthy();
		expect( add.getAttribute( 'aria-disabled' ) ).toBe( 'true' );
		expect(
			screen.getByText( 'A quiz can have up to 5 questions.' )
		).toBeTruthy();
		fireEvent.click( add );
		expect( screen.queryByLabelText( 'Question 6' ) ).toBeNull();

		const { questions } = await quizOfSave();
		expect( questions.map( ( q ) => q.id ) ).toEqual( [
			'q1',
			'q2',
			'q3',
			'q4',
			'q5',
		] );
		const ids = questions.flatMap( ( q ) =>
			q.answers.map( ( a ) => a.id )
		);
		expect( ids ).toHaveLength( 10 );
		expect( new Set( ids ).size ).toBe( 10 );
	} );

	it( 'removes and moves questions', async () => {
		open( 'products' );
		fireEvent.click(
			await screen.findByRole( 'button', {
				name: 'Move Question 1 down',
			} )
		);
		expect( screen.getByLabelText( 'Question 1' ).value ).toBe( 'Budget?' );
		expect(
			screen
				.getByRole( 'button', { name: 'Move Question 1 up' } )
				.getAttribute( 'aria-disabled' )
		).toBe( 'true' );
		fireEvent.click(
			screen.getByRole( 'button', { name: 'Remove Question 2' } )
		);
		expect( screen.queryByLabelText( 'Question 2' ) ).toBeNull();
		const { questions } = await quizOfSave();
		expect( questions.map( ( q ) => q.id ) ).toEqual( [ 'q2' ] );
	} );

	it( 'adds, moves and removes answers between two and six', async () => {
		open( 'products' );
		const add = await screen.findByRole( 'button', {
			name: 'Add answer to Question 1',
		} );
		// Two answers: neither can be removed.
		expect(
			screen
				.getByRole( 'button', {
					name: 'Remove Answer 1 of question 1',
				} )
				.getAttribute( 'aria-disabled' )
		).toBe( 'true' );
		[ 1, 2, 3, 4 ].forEach( () => fireEvent.click( add ) );
		expect(
			screen.getByLabelText( 'Answer 6 of question 1' )
		).toBeTruthy();
		expect( add.getAttribute( 'aria-disabled' ) ).toBe( 'true' );
		fireEvent.click( add );
		expect(
			screen.queryByLabelText( 'Answer 7 of question 1' )
		).toBeNull();

		fireEvent.click(
			screen.getByRole( 'button', {
				name: 'Move Answer 1 of question 1 down',
			} )
		);
		fireEvent.click(
			screen.getByRole( 'button', {
				name: 'Remove Answer 6 of question 1',
			} )
		);
		const { questions } = await quizOfSave();
		expect( questions[ 0 ].answers.map( ( a ) => a.id ) ).toEqual( [
			'a2',
			'a1',
			'a5',
			'a6',
			'a7',
		] );
	} );

	it( 'saves what an answer matches and its price band', async () => {
		open( 'products' );
		await screen.findByLabelText( 'Question 1' );
		fireEvent.click(
			screen.getAllByRole( 'button', { name: /^Shows:/ } )[ 0 ]
		);
		const cosmetics = await screen.findByRole( 'checkbox', {
			name: 'Cosmetics (Category)',
		} );
		fireEvent.click( cosmetics );
		fireEvent.click(
			screen.getByRole( 'checkbox', { name: 'Vegan (Tag)' } )
		);
		fireEvent.click(
			screen.getByRole( 'checkbox', { name: 'Red (Colour)' } )
		);
		// Picked terms show as chips that take them off again.
		fireEvent.click(
			screen.getByRole( 'button', {
				name: 'Remove Vegan from Answer 1 of question 1',
			} )
		);
		fireEvent.change( screen.getAllByLabelText( 'From' )[ 0 ], {
			target: { value: '5' },
		} );
		fireEvent.change( screen.getAllByLabelText( 'To' )[ 0 ], {
			target: { value: '25' },
		} );
		// The toggle sums up what the answer shows.
		expect(
			screen.getAllByRole( 'button', { name: /^Shows:/ } )[ 0 ]
				.textContent
		).toBe( 'Shows: Cosmetics, Red · $5–$25' );
		const first = ( await quizOfSave() ).questions[ 0 ].answers[ 0 ];
		expect( first.terms ).toEqual( [ 7, 31 ] );
		expect( first.price_min ).toBe( 5 );
		expect( first.price_max ).toBe( 25 );
	} );

	it( 'sums up a price-only answer by its price alone', async () => {
		open( 'products' );
		await screen.findByLabelText( 'Question 1' );
		fireEvent.click(
			screen.getAllByRole( 'button', { name: /^Shows:/ } )[ 0 ]
		);
		await screen.findByRole( 'checkbox', { name: 'Vegan (Tag)' } );
		fireEvent.change( screen.getAllByLabelText( 'To' )[ 0 ], {
			target: { value: '30' },
		} );
		expect(
			screen.getAllByRole( 'button', { name: /^Shows:/ } )[ 0 ]
				.textContent
		).toBe( 'Shows: up to $30' );
	} );

	it( 'filters the terms as you type', async () => {
		open( 'products' );
		await screen.findByLabelText( 'Question 1' );
		fireEvent.click(
			screen.getAllByRole( 'button', { name: /^Shows:/ } )[ 0 ]
		);
		await screen.findByRole( 'checkbox', { name: 'Vegan (Tag)' } );
		fireEvent.change(
			screen.getByRole( 'searchbox', {
				name: 'Search categories, tags and attributes for Answer 1 of question 1',
			} ),
			{ target: { value: 'veg' } }
		);
		expect(
			screen.queryByRole( 'checkbox', { name: 'Cosmetics (Category)' } )
		).toBeNull();
		expect(
			screen.getByRole( 'checkbox', { name: 'Vegan (Tag)' } )
		).toBeTruthy();
	} );

	it( 'still lists categories and tags when attributes cannot be loaded', async () => {
		api.getAttributes.mockRejectedValue( new Error( 'No' ) );
		open( 'products' );
		await screen.findByLabelText( 'Question 1' );
		fireEvent.click(
			screen.getAllByRole( 'button', { name: /^Shows:/ } )[ 0 ]
		);
		expect(
			await screen.findByRole( 'checkbox', { name: 'Vegan (Tag)' } )
		).toBeTruthy();
	} );

	it( 'saves an answer picture chosen in the media library', async () => {
		pickImage.mockResolvedValue( 77 );
		open( 'products' );
		fireEvent.click(
			await screen.findByRole( 'button', {
				name: 'Choose image for Answer 2 of question 2',
			} )
		);
		await waitFor( () =>
			expect(
				screen.getByRole( 'button', {
					name: 'Remove image from Answer 2 of question 2',
				} )
			).toBeTruthy()
		);
		expect(
			( await quizOfSave() ).questions[ 1 ].answers[ 1 ].image_id
		).toBe( 77 );
	} );

	it( 'asks for a label on every answer and at least one question', async () => {
		api.getCampaign.mockResolvedValue(
			campaign(
				quizConfig( {
					questions: [
						{
							id: 'q1',
							text: 'Skin?',
							answers: [
								answer( 'a1', 'Dry' ),
								answer( 'a2', '' ),
							],
						},
					],
				} )
			)
		);
		open( 'products' );
		await screen.findByLabelText( 'Question 1' );
		fireEvent.click(
			screen.getByRole( 'button', { name: 'Next: Result' } )
		);
		expect(
			await screen.findByText( 'Give every answer a label.' )
		).toBeTruthy();
		expect(
			screen.getAllByText(
				'Add at least one question with a title and two answers.'
			).length
		).toBeGreaterThan( 0 );
		expect(
			screen
				.getByLabelText( 'Answer 2 of question 1' )
				.getAttribute( 'aria-invalid' )
		).toBe( 'true' );
	} );

	it( 'has no box size, steps or gift extras for a quiz', async () => {
		open( 'discounts' );
		await screen.findByLabelText( 'Products in the result' );
		expect( screen.queryByText( /^Box type/ ) ).toBeNull();
		expect( screen.queryByText( /^Box rules/ ) ).toBeNull();
		expect( screen.queryByText( 'Box holds up to' ) ).toBeNull();
		expect( screen.queryByText( /^Extras/ ) ).toBeNull();
		expect( screen.queryByText( 'Gift wrap' ) ).toBeNull();
		expect( screen.queryByText( 'Discount tiers' ) ).toBeNull();
	} );

	it( 'hides the shopping flow in Design', async () => {
		open( 'design' );
		await screen.findByLabelText( 'Box name' );
		await act( async () => {
			fireEvent.click(
				screen.getByRole( 'radio', { name: 'Template' } )
			);
		} );
		expect( screen.getByText( /^Next, open Style/ ) ).toBeTruthy();
		expect( screen.queryByText( 'Shopping flow' ) ).toBeNull();
	} );
} );

describe( 'quiz result panel', () => {
	it( 'writes the result size, discount and intro to the config', async () => {
		open( 'discounts' );
		fireEvent.change(
			await screen.findByLabelText( 'Products in the result' ),
			{ target: { value: '5' } }
		);
		fireEvent.change(
			screen.getByLabelText( 'Taking the full set saves' ),
			{ target: { value: '15' } }
		);
		fireEvent.change( screen.getByLabelText( 'Intro line' ), {
			target: { value: 'Find your routine' },
		} );
		expect(
			screen.getByText(
				'Used to fill gaps so the result is never empty.'
			)
		).toBeTruthy();
		const quiz = await quizOfSave();
		expect( quiz.size ).toBe( 5 );
		expect( quiz.value ).toBe( 15 );
		expect( quiz.discount_type ).toBe( 'percent' );
		expect( quiz.intro ).toBe( 'Find your routine' );
	} );

	it( 'switches to an amount off', async () => {
		open( 'discounts' );
		await screen.findByLabelText( 'Products in the result' );
		await act( async () => {
			fireEvent.click(
				screen.getByRole( 'radio', { name: 'Amount off' } )
			);
		} );
		expect( ( await quizOfSave() ).discount_type ).toBe( 'fixed_amount' );
	} );

	it( 'asks for a discount above zero', async () => {
		api.getCampaign.mockResolvedValue(
			campaign( quizConfig( { value: 0 } ) )
		);
		open( 'discounts' );
		await screen.findByLabelText( 'Products in the result' );
		fireEvent.click( screen.getByRole( 'button', { name: 'Next: Look' } ) );
		expect(
			await screen.findByText(
				'Set a discount above zero for the full set.'
			)
		).toBeTruthy();
	} );

	it( 'picks fallback products', async () => {
		open( 'discounts' );
		fireEvent.click(
			await screen.findByRole( 'checkbox', {
				name: 'Add Brown Butter Chip',
			} )
		);
		expect( ( await quizOfSave() ).fallback ).toEqual( [ 11 ] );
	} );

	it( 'adds a fixed result for one answer to each question, with its products', async () => {
		open( 'discounts' );
		fireEvent.click(
			await screen.findByRole( 'button', { name: 'Fixed results' } )
		);
		fireEvent.click(
			screen.getByRole( 'button', { name: 'Add fixed result' } )
		);
		expect(
			screen.getByText(
				'Pick an answer for every question, or this result is never used.'
			)
		).toBeTruthy();
		fireEvent.change( screen.getByLabelText( 'Skin? (fixed result 1)' ), {
			target: { value: 'a2' },
		} );
		fireEvent.change( screen.getByLabelText( 'Budget? (fixed result 1)' ), {
			target: { value: 'a3' },
		} );
		expect(
			screen.queryByText(
				'Pick an answer for every question, or this result is never used.'
			)
		).toBeNull();
		// The fallback list above has the same product; the fixed result's list is the last.
		// Wait for both lists to load, so the last box is the fixed result's.
		await waitFor( () =>
			expect(
				screen.getAllByRole( 'checkbox', {
					name: 'Add Brown Butter Chip',
				} )
			).toHaveLength( 2 )
		);
		const boxes = screen.getAllByRole( 'checkbox', {
			name: 'Add Brown Butter Chip',
		} );
		fireEvent.click( boxes[ boxes.length - 1 ] );
		expect( ( await quizOfSave() ).pins ).toEqual( [
			{ answers: [ 'a2', 'a3' ], ids: [ 11 ] },
		] );
	} );

	it( 'removes a fixed result', async () => {
		api.getCampaign.mockResolvedValue(
			campaign(
				quizConfig( {
					pins: [ { answers: [ 'a1', 'a3' ], ids: [ 11 ] } ],
				} )
			)
		);
		open( 'discounts' );
		fireEvent.click(
			await screen.findByRole( 'button', {
				name: /Fixed result 1: Dry · Low/,
			} )
		);
		fireEvent.click(
			await screen.findByRole( 'button', {
				name: 'Remove fixed result 1',
			} )
		);
		expect( ( await quizOfSave() ).pins ).toEqual( [] );
	} );

	it( 'drops fixed results when an answer they use is removed', async () => {
		api.getCampaign.mockResolvedValue(
			campaign(
				quizConfig( {
					pins: [ { answers: [ 'a1', 'a3' ], ids: [ 11 ] } ],
				} )
			)
		);
		open( 'products' );
		fireEvent.click(
			await screen.findByRole( 'button', {
				name: 'Add answer to Question 1',
			} )
		);
		fireEvent.click(
			screen.getByRole( 'button', {
				name: 'Remove Answer 1 of question 1',
			} )
		);
		expect( ( await quizOfSave() ).pins ).toEqual( [] );
	} );
} );

describe( 'quiz in the preview', () => {
	// What the preview page sends the editor when a shopper finishes the quiz.
	function ask(
		iframe,
		data,
		origin = ORIGIN,
		source = iframe.contentWindow
	) {
		act( () => {
			window.dispatchEvent(
				new MessageEvent( 'message', {
					data: { type: 'mmbb:preview:quiz', boxId: 5, ...data },
					origin,
					source,
				} )
			);
		} );
	}

	const setup = async () => {
		const view = open( 'products' );
		await screen.findByLabelText( 'Question 1' );
		const iframe = view.container.querySelector( 'iframe.mmbb-ed__iframe' );
		return {
			iframe,
			post: jest.spyOn( iframe.contentWindow, 'postMessage' ),
		};
	};

	it( 'sends the draft quiz and the answers to the server and replies with the products', async () => {
		api.previewQuiz.mockResolvedValue( {
			products: [ { product_id: 11 } ],
			set_size: 1,
		} );
		const { iframe, post } = await setup();
		// An unsaved edit is part of what is tested.
		fireEvent.change( screen.getByLabelText( 'Question 1' ), {
			target: { value: 'Changed?' },
		} );
		ask( iframe, { requestId: 3, answers: [ 'a1', 'a3' ] } );
		await waitFor( () => expect( post ).toHaveBeenCalled() );
		expect( api.previewQuiz ).toHaveBeenCalledTimes( 1 );
		const [ config, answers ] = api.previewQuiz.mock.calls[ 0 ];
		expect( config.quiz.questions[ 0 ].text ).toBe( 'Changed?' );
		expect( answers ).toEqual( [ 'a1', 'a3' ] );
		expect( post ).toHaveBeenCalledWith(
			{
				type: 'mmbb:preview:quiz-result',
				boxId: 5,
				requestId: 3,
				products: [ { product_id: 11 } ],
				set_size: 1,
			},
			ORIGIN
		);
	} );

	it( 'replies with the server message when the result cannot be made', async () => {
		api.previewQuiz.mockRejectedValue( {
			code: 'mmbb_quiz_answers',
			message: 'Pick one answer for every question.',
		} );
		const { iframe, post } = await setup();
		ask( iframe, { requestId: 4, answers: [ 'a1' ] } );
		await waitFor( () => expect( post ).toHaveBeenCalled() );
		expect( post ).toHaveBeenCalledWith(
			{
				type: 'mmbb:preview:quiz-result',
				boxId: 5,
				requestId: 4,
				error: 'Pick one answer for every question.',
			},
			ORIGIN
		);
	} );

	it( 'ignores other origins, other windows and other boxes', async () => {
		const { iframe, post } = await setup();
		ask(
			iframe,
			{ requestId: 1, answers: [ 'a1', 'a3' ] },
			'https://evil.test'
		);
		ask(
			iframe,
			{ requestId: 2, answers: [ 'a1', 'a3' ] },
			ORIGIN,
			window
		);
		ask( iframe, { requestId: 3, boxId: 9, answers: [ 'a1', 'a3' ] } );
		ask( iframe, { requestId: 4, answers: 'a1' } );
		expect( api.previewQuiz ).not.toHaveBeenCalled();
		expect( post ).not.toHaveBeenCalled();
	} );
} );
