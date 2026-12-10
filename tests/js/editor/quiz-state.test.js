import {
	addQuizAnswer,
	addQuizQuestion,
	moveQuizAnswer,
	moveQuizQuestion,
	nextQuizId,
	QUIZ_DEFAULTS,
	QUIZ_LIMITS,
	quizOf,
	removeQuizAnswer,
	removeQuizQuestion,
	stepForPath,
	validateAll,
	validateStep,
} from '../../../src/admin/editor/state';
import { pinAnswers, pinAnswerFor } from '../../../src/admin/editor/QuizResult';

const answer = ( id, label = id ) => ( {
	id,
	label,
	image_id: 0,
	terms: [],
	price_min: 0,
	price_max: 0,
} );

const question = ( id, text, answers ) => ( { id, text, answers } );

const quiz = ( overrides = {} ) => ( {
	...QUIZ_DEFAULTS,
	questions: [
		question( 'q1', 'Skin?', [ answer( 'a1' ), answer( 'a2' ) ] ),
		question( 'q2', 'Budget?', [ answer( 'a3' ), answer( 'a4' ) ] ),
	],
	...overrides,
} );

const draftOf = ( overrides = {}, title = 'Quiz' ) => ( {
	title,
	config: {
		type: 'quiz',
		quiz: quiz( overrides ),
		schedule: { start: null, end: null, countdown_days: 0 },
	},
} );

describe( 'quiz config helpers', () => {
	it( 'reads the quiz with defaults for anything missing', () => {
		expect( quizOf( { type: 'quiz' } ) ).toEqual( QUIZ_DEFAULTS );
		expect( QUIZ_DEFAULTS ).toEqual( {
			questions: [],
			size: 3,
			fallback: [],
			pins: [],
			discount_type: 'percent',
			value: 10,
			intro: '',
		} );
		expect( quizOf( { quiz: { size: 5, value: 20 } } ) ).toMatchObject( {
			size: 5,
			value: 20,
			discount_type: 'percent',
		} );
	} );

	it( 'makes the next free id', () => {
		expect( nextQuizId( 'q', [] ) ).toBe( 'q1' );
		expect( nextQuizId( 'q', [ 'q1', 'q2' ] ) ).toBe( 'q3' );
		// One past the count, skipping ids that are taken.
		expect( nextQuizId( 'a', [ 'a2', 'a3' ] ) ).toBe( 'a4' );
		expect( nextQuizId( 'a', [ 'a1', 'a3' ] ) ).toBe( 'a4' );
	} );

	it( 'adds a question with two answers and ids that are free across the whole quiz', () => {
		const next = addQuizQuestion( quiz() );
		expect( next.questions ).toHaveLength( 3 );
		const added = next.questions[ 2 ];
		expect( added.id ).toBe( 'q3' );
		expect( added.text ).toBe( '' );
		expect( added.answers.map( ( a ) => a.id ) ).toEqual( [ 'a5', 'a6' ] );
		expect( added.answers[ 0 ] ).toEqual( {
			id: 'a5',
			label: '',
			image_id: 0,
			terms: [],
			price_min: 0,
			price_max: 0,
		} );
	} );

	it( 'stops at five questions', () => {
		let current = quiz( { questions: [] } );
		for ( let i = 0; i < 7; i++ ) {
			current = { ...current, ...addQuizQuestion( current ) };
		}
		expect( current.questions ).toHaveLength( QUIZ_LIMITS.maxQuestions );
		const ids = current.questions.flatMap( ( q ) =>
			q.answers.map( ( a ) => a.id )
		);
		expect( new Set( ids ).size ).toBe( ids.length );
	} );

	it( 'removes a question and takes its answers out of the fixed results', () => {
		const pins = [
			{ answers: [ 'a1', 'a3' ], ids: [ 5 ] },
			{ answers: [ 'a3' ], ids: [ 6 ] },
		];
		const next = removeQuizQuestion( quiz( { pins } ), 0 );
		expect( next.questions.map( ( q ) => q.id ) ).toEqual( [ 'q2' ] );
		expect( next.pins ).toEqual( [
			{ answers: [ 'a3' ], ids: [ 5 ] },
			{ answers: [ 'a3' ], ids: [ 6 ] },
		] );
		const last = removeQuizQuestion( { ...quiz( { pins } ), ...next }, 0 );
		expect( last.questions ).toEqual( [] );
		expect( last.pins ).toEqual( [] );
	} );

	it( 'moves a question and keeps the answers with it', () => {
		const next = moveQuizQuestion( quiz(), 0, 1 );
		expect( next.questions.map( ( q ) => q.id ) ).toEqual( [ 'q2', 'q1' ] );
		expect( next.questions[ 1 ].answers.map( ( a ) => a.id ) ).toEqual( [
			'a1',
			'a2',
		] );
		expect( moveQuizQuestion( quiz(), 0, -1 ).questions ).toEqual(
			quiz().questions
		);
	} );

	it( 'adds answers up to six, with ids no other answer has', () => {
		let current = quiz();
		for ( let i = 0; i < 6; i++ ) {
			current = { ...current, ...addQuizAnswer( current, 0 ) };
		}
		const first = current.questions[ 0 ].answers;
		expect( first ).toHaveLength( QUIZ_LIMITS.maxAnswers );
		expect( first.map( ( a ) => a.id ) ).toEqual( [
			'a1',
			'a2',
			'a5',
			'a6',
			'a7',
			'a8',
		] );
		const all = current.questions.flatMap( ( q ) =>
			q.answers.map( ( a ) => a.id )
		);
		expect( new Set( all ).size ).toBe( all.length );
	} );

	it( 'keeps two answers on a question and drops fixed results that used a removed answer', () => {
		const pins = [
			{ answers: [ 'a1', 'a3' ], ids: [ 5 ] },
			{ answers: [ 'a2', 'a3' ], ids: [ 6 ] },
		];
		const withThree = {
			...quiz( { pins } ),
			...addQuizAnswer( quiz( { pins } ), 0 ),
		};
		const next = removeQuizAnswer( withThree, 0, 0 );
		expect( next.questions[ 0 ].answers.map( ( a ) => a.id ) ).toEqual( [
			'a2',
			'a5',
		] );
		expect( next.pins ).toEqual( [ pins[ 1 ] ] );
		// Two answers is the least.
		const again = removeQuizAnswer( { ...withThree, ...next }, 0, 0 );
		expect( again.questions[ 0 ].answers ).toHaveLength( 2 );
		expect( again.pins ).toEqual( [ pins[ 1 ] ] );
	} );

	it( 'moves an answer within its question', () => {
		const next = moveQuizAnswer( quiz(), 1, 0, 1 );
		expect( next.questions[ 1 ].answers.map( ( a ) => a.id ) ).toEqual( [
			'a4',
			'a3',
		] );
		expect( next.questions[ 0 ].answers.map( ( a ) => a.id ) ).toEqual( [
			'a1',
			'a2',
		] );
	} );

	it( 'keeps one answer per question in a fixed result', () => {
		const { questions } = quiz();
		const pin = { answers: [ 'a2', 'a3' ], ids: [] };
		expect( pinAnswerFor( pin, questions[ 0 ] ) ).toBe( 'a2' );
		expect( pinAnswerFor( pin, questions[ 1 ] ) ).toBe( 'a3' );
		expect( pinAnswerFor( { answers: [], ids: [] }, questions[ 1 ] ) ).toBe(
			''
		);
		// A new answer for question 2 replaces its old one, in question order.
		expect( pinAnswers( questions, pin, 1, 'a4' ) ).toEqual( [
			'a2',
			'a4',
		] );
		expect( pinAnswers( questions, pin, 0, '' ) ).toEqual( [ 'a3' ] );
	} );
} );

describe( 'quiz validation', () => {
	it( 'asks for a question with a title and two labelled answers', () => {
		const message =
			'Add at least one question with a title and two answers.';
		expect( validateStep( 'products', draftOf() ) ).toEqual( {} );
		expect(
			validateStep( 'products', draftOf( { questions: [] } ) )
		).toEqual( { 'quiz.questions': message } );
		// No title: shoppers are not asked it.
		expect(
			validateStep(
				'products',
				draftOf( {
					questions: [
						question( 'q1', '  ', [
							answer( 'a1' ),
							answer( 'a2' ),
						] ),
					],
				} )
			)
		).toHaveProperty( [ 'quiz.questions' ], message );
		// One labelled answer is not enough.
		expect(
			validateStep(
				'products',
				draftOf( {
					questions: [
						question( 'q1', 'Skin?', [
							answer( 'a1' ),
							answer( 'a2', '' ),
						] ),
					],
				} )
			)
		).toHaveProperty( [ 'quiz.questions' ], message );
	} );

	it( 'names every answer without a label, even on a question that is left out', () => {
		const errors = validateStep(
			'products',
			draftOf( {
				questions: [
					question( 'q1', 'Skin?', [
						answer( 'a1' ),
						answer( 'a2' ),
					] ),
					question( 'q2', '', [
						answer( 'a3', '' ),
						answer( 'a4', ' ' ),
					] ),
				],
			} )
		);
		expect( errors ).toEqual( {
			'quiz.questions.1.answers.0.label': 'Give every answer a label.',
			'quiz.questions.1.answers.1.label': 'Give every answer a label.',
		} );
	} );

	it( 'needs a discount above zero, and no more than 90 percent', () => {
		const rules = ( overrides ) =>
			validateStep( 'discounts', draftOf( overrides ) );
		expect( rules( { value: 10 } ) ).toEqual( {} );
		expect( rules( { value: 0 } ) ).toEqual( {
			'quiz.value': 'Set a discount above zero for the full set.',
		} );
		expect( rules( { value: '' } ) ).toHaveProperty( [ 'quiz.value' ] );
		expect( rules( { value: 95 } ) ).toEqual( {
			'quiz.value': 'Percent discounts go up to 90.',
		} );
		expect( rules( { discount_type: 'fixed_amount', value: 95 } ) ).toEqual(
			{}
		);
	} );

	it( 'does not check box size, tiers or products for a quiz', () => {
		const draft = draftOf();
		expect( validateAll( draft ) ).toEqual( {} );
		expect( validateStep( 'rules', draft ) ).toEqual( {} );
	} );

	it( 'sends each quiz field to the step that shows it', () => {
		expect( stepForPath( 'quiz.questions' ) ).toBe( 'products' );
		expect( stepForPath( 'quiz.questions.1.answers.0.label' ) ).toBe(
			'products'
		);
		expect( stepForPath( 'quiz.value' ) ).toBe( 'discounts' );
		expect( stepForPath( 'quiz.size' ) ).toBe( 'discounts' );
	} );
} );
