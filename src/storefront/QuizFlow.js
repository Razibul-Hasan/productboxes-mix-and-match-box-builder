import { useEffect, useId, useRef, useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import {
	Badge,
	Button,
	Checkbox,
	Notice,
	PricePair,
	useMoney,
} from '../components';
import Media from '../components/Media';
import { quote } from '../shared/pricing';
import AnswerCard from './AnswerCard';
import { fetchQuizResult } from './api';
import { track } from './track';

const MAX_PER_ROW = 4;

/**
 * The discount of the full set as the footer words it: "10%" or "$5.00".
 *
 * @param {Object}   quiz        { discount_type, value }.
 * @param {Function} formatMoney Formats minor units.
 * @param {Function} convert     Converts a store-currency number to minor units.
 * @return {string} Wording, '' when the quiz has no discount.
 */
function saving( quiz, formatMoney, convert ) {
	const value = Number( quiz.value );
	if ( ! Number.isFinite( value ) || value <= 0 ) {
		return '';
	}
	return quiz.discount_type === 'percent'
		? `${ value }%`
		: formatMoney( convert( value ) );
}

function answerLabel( question, id ) {
	const found = ( question.answers || [] ).find( ( row ) => row.id === id );
	return found ? found.label : '';
}

function ResultRow( { row, on, narrow, onToggle } ) {
	const nameId = useId();
	const out = row.stock === 0;
	const blurb = row.description || row.meta || '';
	return (
		<li
			className={ `mmbb-quiz__item${ on ? '' : ' is-off' }${
				narrow ? ' is-narrow' : ''
			}` }
		>
			<span className="mmbb-quiz__thumb">
				<Media image={ row.image || undefined } name="" />
			</span>
			<div className="mmbb-quiz__info">
				{ row.url ? (
					<a
						id={ nameId }
						className="mmbb-quiz__name"
						href={ row.url }
					>
						{ row.name }
					</a>
				) : (
					<span id={ nameId } className="mmbb-quiz__name">
						{ row.name }
					</span>
				) }
				{ blurb ? <p className="mmbb-quiz__blurb">{ blurb }</p> : null }
				<div className="mmbb-quiz__price">
					{ out ? (
						<Badge>
							{ __(
								'Sold out',
								'productboxes-mix-and-match-box-builder'
							) }
						</Badge>
					) : (
						<PricePair
							total={ row.price }
							compareAt={
								row.compare_at > row.price
									? row.compare_at
									: null
							}
						/>
					) }
				</div>
				<Checkbox
					className="mmbb-quiz__tick"
					checked={ on }
					disabled={ out }
					label={ __(
						'In your set',
						'productboxes-mix-and-match-box-builder'
					) }
					aria-describedby={ nameId }
					onChange={ ( next ) => onToggle( row, next ) }
				/>
			</div>
		</li>
	);
}

function Skeleton( { count } ) {
	return (
		<ul className="mmbb-quiz__list is-loading" aria-hidden="true">
			{ Array.from( { length: count } ).map( ( _, index ) => (
				<li key={ index } className="mmbb-quiz__item is-skeleton">
					<span className="mmbb-quiz__thumb" />
					<div className="mmbb-quiz__info">
						<span className="mmbb-quiz__bone" />
						<span className="mmbb-quiz__bone is-short" />
					</div>
				</li>
			) ) }
		</ul>
	);
}

/**
 * The preference quiz: one question per screen, then the set picked from the answers.
 *
 * Results come from the server (or from `quizResult` in the editor's preview). The
 * full-set discount works like a curated set: it needs every item of the result.
 *
 * @param {Object}   props
 * @param {Object}   props.payload    Storefront payload.
 * @param {number}   props.decimals   Currency decimals.
 * @param {Function} props.convert    Converts a store-currency number to minor units.
 * @param {boolean}  props.narrow     Two columns of answers, stacked rows and a sticky footer.
 * @param {boolean}  props.busy       Adding to the cart.
 * @param {boolean}  props.preview    Editor preview: add to cart is off.
 * @param {string}   props.error      Message from a failed add to cart.
 * @param {string}   props.ctaLabel   Owner's button label, used when the full set is taken.
 * @param {Function} props.quizResult Optional `( answers ) => Promise<{ products, set_size }>`, the editor's stand-in for the endpoint.
 * @param {Function} props.onSubmit   Called with (rows, answers) to add the ticked items to the cart.
 */
export default function QuizFlow( {
	payload,
	decimals,
	convert,
	narrow,
	busy,
	preview,
	error,
	ctaLabel,
	quizResult,
	onSubmit,
} ) {
	const formatMoney = useMoney();
	const headingId = useId();
	const { config } = payload;
	const quiz = config.quiz || {};
	const questions = Array.isArray( quiz.questions ) ? quiz.questions : [];
	const total = questions.length;

	const [ step, setStep ] = useState( 0 );
	const [ answers, setAnswers ] = useState( [] );
	const [ load, setLoad ] = useState( { status: 'idle' } );
	const [ picked, setPicked ] = useState( [] );
	// Changing one answer from the result: the shopper goes back to the set straight after.
	const [ editing, setEditing ] = useState( false );

	const rootRef = useRef( null );
	const headingRef = useRef( null );
	const first = useRef( true );
	const started = useRef( false );
	const completed = useRef( false );
	const request = useRef( 0 );

	// A answer that is still loading when the shopper leaves is dropped.
	useEffect(
		() => () => {
			request.current++;
		},
		[]
	);

	// A new screen: bring it into view and tell screen readers where they are.
	useEffect( () => {
		if ( first.current ) {
			first.current = false;
			return;
		}
		const root = rootRef.current;
		if ( root && typeof root.scrollIntoView === 'function' ) {
			const still =
				typeof window.matchMedia === 'function' &&
				window.matchMedia( '(prefers-reduced-motion: reduce)' ).matches;
			root.scrollIntoView( {
				behavior: still ? 'auto' : 'smooth',
				block: 'start',
			} );
		}
		headingRef.current?.focus( { preventScroll: true } );
	}, [ step ] );

	if ( ! total ) {
		return null;
	}

	const onResult = step >= total;
	const event = { campaignId: payload.id, tracking: payload.tracking };

	async function run( list ) {
		if ( typeof quizResult === 'function' ) {
			try {
				const data = await quizResult( list );
				const products = Array.isArray( data?.products )
					? data.products
					: [];
				return {
					ok: true,
					products,
					setSize: Number( data?.set_size ) || products.length,
				};
			} catch ( failure ) {
				return {
					ok: false,
					code: 'preview',
					message:
						failure?.message ||
						__(
							'Results show on your live page.',
							'productboxes-mix-and-match-box-builder'
						),
				};
			}
		}
		if ( preview ) {
			return {
				ok: false,
				code: 'preview',
				message: __(
					'Results show on your live page.',
					'productboxes-mix-and-match-box-builder'
				),
			};
		}
		return fetchQuizResult( {
			cart: payload.cart,
			campaignId: payload.id,
			answers: list,
		} );
	}

	async function fetchSet( list ) {
		const token = ++request.current;
		setLoad( { status: 'loading' } );
		const out = await run( list );
		if ( token !== request.current ) {
			return;
		}
		if ( ! out.ok ) {
			setLoad( {
				status: 'error',
				code: out.code,
				message: out.message,
			} );
			return;
		}
		setPicked(
			out.products
				.filter( ( row ) => row.stock !== 0 )
				.map( ( row ) => row.id )
		);
		setLoad( {
			status: 'ready',
			products: out.products,
			setSize: out.setSize,
		} );
		if ( ! completed.current ) {
			completed.current = true;
			track( 'quiz_complete', event );
		}
	}

	function choose( answer ) {
		if ( editing ) {
			// The other answers still stand: swap this one and find the new set.
			const changed = answers.slice();
			changed[ step ] = answer.id;
			setAnswers( changed );
			setEditing( false );
			setStep( total );
			fetchSet( changed );
			return;
		}
		const next = answers.slice( 0, step );
		next[ step ] = answer.id;
		setAnswers( next );
		if ( ! started.current ) {
			started.current = true;
			track( 'quiz_start', event );
		}
		setStep( step + 1 );
		if ( step + 1 >= total ) {
			fetchSet( next );
		}
	}

	function retake() {
		request.current++;
		started.current = false;
		completed.current = false;
		setEditing( false );
		setAnswers( [] );
		setPicked( [] );
		setLoad( { status: 'idle' } );
		setStep( 0 );
	}

	function toggle( row, on ) {
		setPicked( ( current ) =>
			on
				? [ ...current, row.id ]
				: current.filter( ( id ) => id !== row.id )
		);
		if ( on ) {
			track( 'add_item', { ...event, productId: row.id } );
		}
	}

	const showHero = payload.view && payload.view.showHero;
	const label = showHero
		? __( 'Find your set', 'productboxes-mix-and-match-box-builder' )
		: config.design.headline ||
		  payload.title ||
		  __( 'Find your set', 'productboxes-mix-and-match-box-builder' );

	function questionScreen() {
		const question = questions[ step ];
		const options = question.answers || [];
		// Pictures on some answers keep the letter tiles for the rest, so the cards line up.
		const pictured = options.some(
			( answer ) => answer.image && answer.image.src
		);
		const perRow = Math.min( MAX_PER_ROW, Math.max( 1, options.length ) );
		const intro =
			quiz.intro ||
			sprintf(
				/* translators: %d: Number of questions. */
				_n(
					'%d quick question, then a set picked from your answers.',
					'%d quick questions, then a set picked from your answers.',
					total,
					'productboxes-mix-and-match-box-builder'
				),
				total
			);
		const position = sprintf(
			/* translators: 1: Current question, 2: Number of questions. */
			__(
				'Question %1$d of %2$d',
				'productboxes-mix-and-match-box-builder'
			),
			step + 1,
			total
		);
		let backLink = null;
		if ( editing ) {
			backLink = (
				<button
					type="button"
					className="mmbb-quiz__link mmbb-quiz__back"
					onClick={ () => {
						setEditing( false );
						setStep( total );
					} }
				>
					{ __(
						'Back to your set',
						'productboxes-mix-and-match-box-builder'
					) }
				</button>
			);
		} else if ( step > 0 ) {
			backLink = (
				<button
					type="button"
					className="mmbb-quiz__link mmbb-quiz__back"
					onClick={ () => setStep( step - 1 ) }
				>
					{ __( 'Back', 'productboxes-mix-and-match-box-builder' ) }
				</button>
			);
		}
		return (
			<>
				{ /* Where the shopper is, in one row: back, the quiz, the question count and the bar. */ }
				<div className="mmbb-quiz__head">
					<div className="mmbb-quiz__where">
						{ backLink }
						<p className="mmbb-quiz__label">
							<span>{ label }</span>
							<span className="mmbb-quiz__count">
								{ position }
							</span>
						</p>
					</div>
					<div
						className="mmbb-quiz__progress"
						role="progressbar"
						aria-valuemin={ 1 }
						aria-valuemax={ total }
						aria-valuenow={ step + 1 }
						aria-valuetext={ position }
					>
						{ questions.map( ( entry, index ) => (
							<span
								key={ entry.id || index }
								className={ `mmbb-quiz__seg${
									index <= step ? ' is-done' : ''
								}` }
							/>
						) ) }
					</div>
				</div>
				<h3
					key={ step }
					id={ headingId }
					ref={ headingRef }
					className="mmbb-builder__subhead mmbb-quiz__question"
					tabIndex={ -1 }
				>
					{ question.text }
				</h3>
				<div
					className="mmbb-quiz__answers"
					role="group"
					aria-labelledby={ headingId }
					style={ { '--mmbb-quiz-cols': perRow } }
				>
					{ options.map( ( answer ) => (
						<AnswerCard
							key={ answer.id }
							label={ answer.label }
							image={ answer.image }
							plain={ ! pictured }
							selected={ answers[ step ] === answer.id }
							onSelect={ () => choose( answer ) }
						/>
					) ) }
				</div>
				{ /* The intro sets the scene once; later questions keep the screen to the question. */ }
				{ step === 0 && ! editing ? (
					<div className="mmbb-quiz__foot">
						<p className="mmbb-quiz__intro">{ intro }</p>
					</div>
				) : null }
			</>
		);
	}

	function resultBody() {
		if ( load.status === 'error' ) {
			const live = load.code !== 'preview';
			return (
				<Notice
					tone={ live ? 'critical' : 'info' }
					action={
						live && load.code !== 'mmbb_nonce_expired' ? (
							<Button
								size="sm"
								onClick={ () => fetchSet( answers ) }
							>
								{ __(
									'Try again',
									'productboxes-mix-and-match-box-builder'
								) }
							</Button>
						) : null
					}
				>
					{ load.message }
				</Notice>
			);
		}
		if ( load.status !== 'ready' ) {
			return (
				<div
					className="mmbb-quiz__loading"
					role="status"
					aria-busy="true"
				>
					<span className="mmbb-sr">
						{ __(
							'Finding your set…',
							'productboxes-mix-and-match-box-builder'
						) }
					</span>
					<Skeleton
						count={ Math.min(
							6,
							Math.max( 1, Number( quiz.size ) || 3 )
						) }
					/>
				</div>
			);
		}

		const rows = load.products;
		if ( ! rows.length ) {
			return (
				<Notice
					tone="warning"
					action={
						<Button size="sm" onClick={ retake }>
							{ __(
								'Retake the quiz',
								'productboxes-mix-and-match-box-builder'
							) }
						</Button>
					}
				>
					{ __(
						'We couldn’t find a set for those answers. Change an answer above, or take the quiz again.',
						'productboxes-mix-and-match-box-builder'
					) }
				</Notice>
			);
		}

		const chosen = rows.filter( ( row ) => picked.includes( row.id ) );
		const count = chosen.length;
		const result = quote(
			config,
			chosen.map( ( row ) => ( {
				product_id: row.product_id,
				variation_id: row.variation_id,
				qty: 1,
				unit_price_minor: row.price,
			} ) ),
			{ set_size: load.setSize, decimals }
		);
		const fullSet = result.valid && Boolean( result.tier );
		const save = saving( quiz, formatMoney, convert );

		let message = '';
		if ( fullSet && result.discount > 0 && save ) {
			message =
				load.setSize === 1
					? sprintf(
							/* translators: %s: Discount, for example "10%". */
							__(
								'Taking it saves %s.',
								'productboxes-mix-and-match-box-builder'
							),
							save
					  )
					: sprintf(
							/* translators: 1: Number of items in the set, 2: Discount, for example "10%". */
							__(
								'Taking all %1$d saves %2$s.',
								'productboxes-mix-and-match-box-builder'
							),
							load.setSize,
							save
					  );
		} else if ( count > 0 && result.valid && result.next && save ) {
			message = sprintf(
				/* translators: %s: Discount, for example "10%". */
				__(
					'Add the rest to save %s',
					'productboxes-mix-and-match-box-builder'
				),
				save
			);
		}

		let cta;
		if ( count === 0 ) {
			cta = __(
				'Choose at least one item',
				'productboxes-mix-and-match-box-builder'
			);
		} else if ( fullSet ) {
			cta =
				ctaLabel ||
				sprintf(
					/* translators: %d: Number of items. */
					_n(
						'Add %d item to cart',
						'Add all %d to cart',
						count,
						'productboxes-mix-and-match-box-builder'
					),
					count
				);
		} else {
			cta = sprintf(
				/* translators: %d: Number of items. */
				_n(
					'Add %d to cart',
					'Add %d to cart',
					count,
					'productboxes-mix-and-match-box-builder'
				),
				count
			);
		}

		return (
			<>
				<ul className="mmbb-quiz__list">
					{ rows.map( ( row ) => (
						<ResultRow
							key={ row.id }
							row={ row }
							narrow={ narrow }
							on={ picked.includes( row.id ) }
							onToggle={ toggle }
						/>
					) ) }
				</ul>
				{ error ? (
					<div role="alert">
						<Notice tone="critical">{ error }</Notice>
					</div>
				) : null }
				<div
					className={ `mmbb-quiz__footer${
						narrow ? ' is-sticky' : ''
					}` }
				>
					<div className="mmbb-quiz__summary" aria-live="polite">
						{ message ? (
							<p className="mmbb-quiz__msg">{ message }</p>
						) : null }
						{ count > 0 ? (
							<PricePair
								size="lg"
								total={
									result.valid
										? result.total
										: result.subtotal
								}
								compareAt={
									result.discount > 0 ? result.subtotal : null
								}
							/>
						) : null }
					</div>
					<Button
						variant="max"
						size="lg"
						className="mmbb-quiz__cta"
						fullWidth={ narrow }
						loading={ busy }
						disabled={ count === 0 || ! result.valid }
						// The preview shows the button as shoppers see it, in the box's colours; the click does nothing there.
						onClick={ () =>
							onSubmit(
								chosen.map( ( row ) => ( {
									product_id: row.product_id,
									variation_id: row.variation_id,
									qty: 1,
								} ) ),
								answers
							)
						}
					>
						{ cta }
					</Button>
					{ preview ? (
						<p className="mmbb-quiz__note">
							{ __(
								'Add to cart is turned off in the editor.',
								'productboxes-mix-and-match-box-builder'
							) }
						</p>
					) : null }
				</div>
			</>
		);
	}

	function resultScreen() {
		const saves = Number( quiz.value ) > 0;
		return (
			<>
				<div className="mmbb-quiz__head">
					<h3
						id={ headingId }
						ref={ headingRef }
						className="mmbb-builder__subhead mmbb-quiz__question"
						tabIndex={ -1 }
					>
						{ __(
							'Picked for you',
							'productboxes-mix-and-match-box-builder'
						) }
					</h3>
					<button
						type="button"
						className="mmbb-quiz__link"
						onClick={ retake }
					>
						{ __(
							'Retake the quiz',
							'productboxes-mix-and-match-box-builder'
						) }
					</button>
				</div>
				<p className="mmbb-quiz__sub">
					{ saves
						? __(
								'Based on your answers. Take the set together and save.',
								'productboxes-mix-and-match-box-builder'
						  )
						: __(
								'Based on your answers.',
								'productboxes-mix-and-match-box-builder'
						  ) }
				</p>
				<ul
					className="mmbb-quiz__chips"
					aria-label={ __(
						'Your answers',
						'productboxes-mix-and-match-box-builder'
					) }
				>
					{ answers.map( ( id, index ) => {
						const text = answerLabel(
							questions[ index ] || {},
							id
						);
						return (
							<li key={ index }>
								{ /* Each answer opens its question again, so one change doesn't mean starting over. */ }
								<button
									type="button"
									className="mmbb-quiz__chip"
									aria-label={ sprintf(
										/* translators: 1: Answer the shopper gave, 2: The question. */
										__(
											'Change “%1$s” (%2$s)',
											'productboxes-mix-and-match-box-builder'
										),
										text,
										( questions[ index ] || {} ).text || ''
									) }
									onClick={ () => {
										setEditing( true );
										setStep( index );
									} }
								>
									<span>{ text }</span>
									<span
										className="mmbb-quiz__chip-edit"
										aria-hidden="true"
									>
										{ __(
											'Change',
											'productboxes-mix-and-match-box-builder'
										) }
									</span>
								</button>
							</li>
						);
					} ) }
				</ul>
				{ resultBody() }
			</>
		);
	}

	return (
		<section
			ref={ rootRef }
			className={ `mmbb-quiz${ narrow ? ' is-narrow' : '' }` }
			aria-busy={ onResult && load.status === 'loading' }
		>
			{ onResult ? resultScreen() : questionScreen() }
		</section>
	);
}
