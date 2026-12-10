import { useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import {
	Button,
	Card,
	CardBody,
	CardHeader,
	CheckboxControl,
	Notice,
	SearchControl,
	TextControl,
	VisuallyHidden,
} from '@wordpress/components';
import { arrowDown, arrowUp, close, plus, trash } from '@wordpress/icons';
import { useAdmin } from '../context';
import {
	HStack,
	InputControlPrefixWrapper,
	Text,
	VStack,
} from '../components/wp';
import { NumberField } from './fields';
import { pickImage, useMediaUrl } from './media';
import {
	addQuizAnswer,
	addQuizQuestion,
	moveQuizAnswer,
	moveQuizQuestion,
	QUIZ_LIMITS,
	quizOf,
	removeQuizAnswer,
	removeQuizQuestion,
} from './state';
import useTermCatalog from './useTermCatalog';

// Most terms shown at once in the picker; typing narrows the list.
const SHOWN_TERMS = 40;

// The picture of an answer: a button that opens the media library, and a way to take it off.
function AnswerImage( { value, name, onChange } ) {
	const url = useMediaUrl( value );
	const choose = async () => {
		const id = await pickImage(
			__(
				'Choose answer image',
				'productboxes-mix-and-match-box-builder'
			),
			__( 'Use this image', 'productboxes-mix-and-match-box-builder' )
		);
		if ( id ) {
			onChange( id );
		}
	};

	return (
		<VStack spacing={ 1 } className="mmbb-quiz__image">
			<button
				type="button"
				className={
					'mmbb-quiz__image-button' + ( value ? ' has-image' : '' )
				}
				onClick={ choose }
				aria-label={
					value
						? sprintf(
								/* translators: %s: Answer name. */
								__(
									'Change image for %s',
									'productboxes-mix-and-match-box-builder'
								),
								name
						  )
						: sprintf(
								/* translators: %s: Answer name. */
								__(
									'Choose image for %s',
									'productboxes-mix-and-match-box-builder'
								),
								name
						  )
				}
			>
				{ value && url ? (
					<img src={ url } alt="" />
				) : (
					<span aria-hidden="true">+</span>
				) }
			</button>
			{ value ? (
				<Button
					className="mmbb-quiz__image-remove"
					icon={ close }
					size="small"
					onClick={ () => onChange( 0 ) }
					label={ sprintf(
						/* translators: %s: Answer name. */
						__(
							'Remove image from %s',
							'productboxes-mix-and-match-box-builder'
						),
						name
					) }
				/>
			) : null }
		</VStack>
	);
}

// What an answer matches: the picked categories, tags and attribute terms as chips, and a search to add more.
function AnswerTerms( { ids, name, catalog, onChange } ) {
	const [ search, setSearch ] = useState( '' );
	const query = search.trim().toLowerCase();
	const full = ids.length >= QUIZ_LIMITS.maxTerms;
	const toggle = ( id ) =>
		onChange(
			ids.includes( id )
				? ids.filter( ( x ) => x !== id )
				: [ ...ids, id ]
		);
	const termName = ( id ) =>
		catalog.byId[ id ]
			? catalog.byId[ id ].name
			: sprintf(
					/* translators: %d: Term ID. */
					__( 'Term #%d', 'productboxes-mix-and-match-box-builder' ),
					id
			  );

	let shown = 0;
	const groups = catalog.groups
		.map( ( group ) => ( {
			...group,
			terms: group.terms.filter( ( term ) => {
				if ( shown >= SHOWN_TERMS ) {
					return false;
				}
				const hit =
					! query || term.name.toLowerCase().includes( query );
				if ( hit ) {
					shown++;
				}
				return hit;
			} ),
		} ) )
		.filter( ( group ) => group.terms.length > 0 );

	return (
		<VStack spacing={ 3 }>
			{ ids.length ? (
				<HStack
					spacing={ 2 }
					justify="flex-start"
					wrap
					className="mmbb-quiz__chips"
				>
					{ ids.map( ( id ) => (
						<Button
							key={ id }
							variant="secondary"
							size="compact"
							icon={ close }
							iconPosition="right"
							label={ sprintf(
								/* translators: 1: Term name, 2: Answer name. */
								__(
									'Remove %1$s from %2$s',
									'productboxes-mix-and-match-box-builder'
								),
								termName( id ),
								name
							) }
							showTooltip={ false }
							onClick={ () => toggle( id ) }
						>
							{ termName( id ) }
						</Button>
					) ) }
				</HStack>
			) : null }
			<SearchControl
				label={ sprintf(
					/* translators: %s: Answer name. */
					__(
						'Search categories, tags and attributes for %s',
						'productboxes-mix-and-match-box-builder'
					),
					name
				) }
				placeholder={ __(
					'Find a category, tag or attribute',
					'productboxes-mix-and-match-box-builder'
				) }
				value={ search }
				onChange={ setSearch }
				__nextHasNoMarginBottom
			/>
			{ catalog.loading ? (
				<Text variant="muted">
					{ __(
						'Loading…',
						'productboxes-mix-and-match-box-builder'
					) }
				</Text>
			) : null }
			{ ! catalog.loading && groups.length === 0 ? (
				<Text variant="muted">
					{ __(
						'Nothing matches.',
						'productboxes-mix-and-match-box-builder'
					) }
				</Text>
			) : null }
			{ groups.length ? (
				<div className="mmbb-quiz__terms">
					{ groups.map( ( group ) => (
						<VStack key={ group.key } spacing={ 1 }>
							<Text weight={ 600 }>{ group.label }</Text>
							{ group.terms.map( ( term ) => {
								const on = ids.includes( term.id );
								return (
									<CheckboxControl
										key={ term.id }
										label={ term.name }
										aria-label={ sprintf(
											/* translators: 1: Term name, 2: Kind of term, such as Category. */
											__(
												'%1$s (%2$s)',
												'productboxes-mix-and-match-box-builder'
											),
											term.name,
											group.label
										) }
										checked={ on }
										disabled={ full && ! on }
										onChange={ () => toggle( term.id ) }
										__nextHasNoMarginBottom
									/>
								);
							} ) }
						</VStack>
					) ) }
				</div>
			) : null }
			{ full ? (
				<Text variant="muted">
					{ sprintf(
						/* translators: %d: Most terms one answer can match. */
						__(
							'An answer can match up to %d.',
							'productboxes-mix-and-match-box-builder'
						),
						QUIZ_LIMITS.maxTerms
					) }
				</Text>
			) : null }
		</VStack>
	);
}

// One answer: picture, label, what it matches, a price band, and the buttons to move or remove it.
function AnswerRow( {
	answer,
	question,
	index,
	count,
	error,
	catalog,
	onSet,
	onMove,
	onRemove,
} ) {
	const { money } = useAdmin();
	const [ open, setOpen ] = useState( false );
	const name = sprintf(
		/* translators: 1: Answer number, 2: Question number. */
		__(
			'Answer %1$d of question %2$d',
			'productboxes-mix-and-match-box-builder'
		),
		index + 1,
		question + 1
	);
	const min = Number( answer.price_min ) || 0;
	const max = Number( answer.price_max ) || 0;
	const cash = ( value ) => ( money.symbol || '' ) + value;
	const termNames = answer.terms.map( ( id ) =>
		catalog.byId[ id ] ? catalog.byId[ id ].name : '#' + id
	);
	let what = __( 'any product', 'productboxes-mix-and-match-box-builder' );
	if ( termNames.length > 2 ) {
		what = sprintf(
			/* translators: 1: First two category names, 2: How many more. */
			__( '%1$s +%2$d more', 'productboxes-mix-and-match-box-builder' ),
			termNames.slice( 0, 2 ).join( ', ' ),
			termNames.length - 2
		);
	} else if ( termNames.length ) {
		what = termNames.join( ', ' );
	}
	let price = '';
	if ( min > 0 && max > 0 ) {
		price = sprintf(
			/* translators: 1: Lowest price, 2: Highest price. */
			__( '%1$s–%2$s', 'productboxes-mix-and-match-box-builder' ),
			cash( min ),
			cash( max )
		);
	} else if ( min > 0 ) {
		price = sprintf(
			/* translators: %s: Lowest price. */
			__( 'from %s', 'productboxes-mix-and-match-box-builder' ),
			cash( min )
		);
	} else if ( max > 0 ) {
		price = sprintf(
			/* translators: %s: Highest price. */
			__( 'up to %s', 'productboxes-mix-and-match-box-builder' ),
			cash( max )
		);
	}
	let summary = price ? what + ' · ' + price : what;
	if ( price && ! termNames.length ) {
		summary = price;
	}
	const toggleText = sprintf(
		/* translators: %s: What the answer shows, such as "Sweets · from $5". */
		__( 'Shows: %s', 'productboxes-mix-and-match-box-builder' ),
		summary
	);
	const prefix = (
		<InputControlPrefixWrapper>
			{ money.symbol || '' }
		</InputControlPrefixWrapper>
	);
	const matchesId = 'mmbb-quiz-matches-' + answer.id;

	return (
		<li className="mmbb-quiz__answer">
			<HStack alignment="flex-start" spacing={ 2 }>
				<AnswerImage
					value={ answer.image_id }
					name={ name }
					onChange={ ( id ) => onSet( 'image_id', id ) }
				/>
				<div className="mmbb-editor__grow">
					<TextControl
						label={ name }
						hideLabelFromVision
						placeholder={ __(
							'Answer, for example Dry skin',
							'productboxes-mix-and-match-box-builder'
						) }
						value={ answer.label }
						maxLength={ QUIZ_LIMITS.label }
						help={ error }
						aria-invalid={ error ? true : undefined }
						onChange={ ( value ) => onSet( 'label', value ) }
						__next40pxDefaultSize
						__nextHasNoMarginBottom
					/>
				</div>
			</HStack>
			<HStack className="mmbb-quiz__answer-tools" spacing={ 1 }>
				<Button
					variant="tertiary"
					size="compact"
					aria-expanded={ open }
					aria-controls={ matchesId }
					className="mmbb-quiz__toggle"
					title={ toggleText }
					onClick={ () => setOpen( ! open ) }
				>
					{ toggleText }
				</Button>
				<HStack spacing={ 0 } justify="flex-end" expanded={ false }>
					<Button
						icon={ arrowUp }
						size="compact"
						accessibleWhenDisabled
						disabled={ index === 0 }
						label={ sprintf(
							/* translators: %s: Answer name. */
							__(
								'Move %s up',
								'productboxes-mix-and-match-box-builder'
							),
							name
						) }
						onClick={ () => onMove( index - 1 ) }
					/>
					<Button
						icon={ arrowDown }
						size="compact"
						accessibleWhenDisabled
						disabled={ index === count - 1 }
						label={ sprintf(
							/* translators: %s: Answer name. */
							__(
								'Move %s down',
								'productboxes-mix-and-match-box-builder'
							),
							name
						) }
						onClick={ () => onMove( index + 1 ) }
					/>
					<Button
						icon={ close }
						size="compact"
						accessibleWhenDisabled
						disabled={ count <= QUIZ_LIMITS.minAnswers }
						label={ sprintf(
							/* translators: %s: Answer name. */
							__(
								'Remove %s',
								'productboxes-mix-and-match-box-builder'
							),
							name
						) }
						onClick={ onRemove }
					/>
				</HStack>
			</HStack>
			{ open ? (
				<VStack
					id={ matchesId }
					spacing={ 3 }
					className="mmbb-quiz__matches"
				>
					<VStack spacing={ 2 }>
						<Text weight={ 600 }>
							{ __(
								'Show products from',
								'productboxes-mix-and-match-box-builder'
							) }
						</Text>
						<Text variant="muted">
							{ __(
								'Tick what fits this answer. A product needs just one. Leave empty for any product.',
								'productboxes-mix-and-match-box-builder'
							) }
						</Text>
						<AnswerTerms
							ids={ answer.terms }
							name={ name }
							catalog={ catalog }
							onChange={ ( ids ) => onSet( 'terms', ids ) }
						/>
					</VStack>
					<fieldset className="mmbb-quiz__price">
						<legend>
							<Text weight={ 600 }>
								{ __(
									'Price per item',
									'productboxes-mix-and-match-box-builder'
								) }
							</Text>
							<VisuallyHidden>
								{ sprintf(
									/* translators: %s: Answer name. */
									__(
										', %s',
										'productboxes-mix-and-match-box-builder'
									),
									name
								) }
							</VisuallyHidden>
						</legend>
						<HStack alignment="top" spacing={ 3 }>
							<NumberField
								label={ __(
									'From',
									'productboxes-mix-and-match-box-builder'
								) }
								prefix={ prefix }
								value={ answer.price_min || '' }
								placeholder={ __(
									'Any',
									'productboxes-mix-and-match-box-builder'
								) }
								onChange={ ( value ) =>
									onSet( 'price_min', value )
								}
							/>
							<NumberField
								label={ __(
									'To',
									'productboxes-mix-and-match-box-builder'
								) }
								prefix={ prefix }
								value={ answer.price_max || '' }
								placeholder={ __(
									'Any',
									'productboxes-mix-and-match-box-builder'
								) }
								onChange={ ( value ) =>
									onSet( 'price_max', value )
								}
							/>
						</HStack>
						<Text variant="muted">
							{ __(
								'Optional. Leave empty to show every price.',
								'productboxes-mix-and-match-box-builder'
							) }
						</Text>
					</fieldset>
				</VStack>
			) : null }
		</li>
	);
}

function QuestionCard( {
	question,
	index,
	count,
	errors,
	catalog,
	onSet,
	onMove,
	onRemove,
	onAddAnswer,
	onMoveAnswer,
	onRemoveAnswer,
} ) {
	const title = sprintf(
		/* translators: %d: Question number. */
		__( 'Question %d', 'productboxes-mix-and-match-box-builder' ),
		index + 1
	);
	return (
		<li className="mmbb-quiz__question">
			<Card size="small">
				<CardHeader>
					<Text weight={ 600 }>{ title }</Text>
					<HStack spacing={ 1 } justify="flex-end" expanded={ false }>
						<Button
							icon={ arrowUp }
							size="compact"
							accessibleWhenDisabled
							disabled={ index === 0 }
							label={ sprintf(
								/* translators: %s: Question name. */
								__(
									'Move %s up',
									'productboxes-mix-and-match-box-builder'
								),
								title
							) }
							onClick={ () => onMove( index - 1 ) }
						/>
						<Button
							icon={ arrowDown }
							size="compact"
							accessibleWhenDisabled
							disabled={ index === count - 1 }
							label={ sprintf(
								/* translators: %s: Question name. */
								__(
									'Move %s down',
									'productboxes-mix-and-match-box-builder'
								),
								title
							) }
							onClick={ () => onMove( index + 1 ) }
						/>
						<Button
							icon={ trash }
							size="compact"
							isDestructive
							label={ sprintf(
								/* translators: %s: Question name. */
								__(
									'Remove %s',
									'productboxes-mix-and-match-box-builder'
								),
								title
							) }
							onClick={ onRemove }
						/>
					</HStack>
				</CardHeader>
				<CardBody>
					<VStack spacing={ 3 }>
						<TextControl
							label={ title }
							hideLabelFromVision
							placeholder={ __(
								'What is your skin like?',
								'productboxes-mix-and-match-box-builder'
							) }
							value={ question.text }
							maxLength={ QUIZ_LIMITS.text }
							onChange={ ( value ) => onSet( 'text', value ) }
							__next40pxDefaultSize
							__nextHasNoMarginBottom
						/>
						<ul className="mmbb-quiz__answers">
							{ question.answers.map( ( answer, ai ) => (
								<AnswerRow
									key={ answer.id }
									answer={ answer }
									question={ index }
									index={ ai }
									count={ question.answers.length }
									error={
										errors[
											'quiz.questions.' +
												index +
												'.answers.' +
												ai +
												'.label'
										]
									}
									catalog={ catalog }
									onSet={ ( field, value ) =>
										onSet(
											'answers.' + ai + '.' + field,
											value
										)
									}
									onMove={ ( to ) => onMoveAnswer( ai, to ) }
									onRemove={ () => onRemoveAnswer( ai ) }
								/>
							) ) }
						</ul>
						<div>
							<Button
								variant="secondary"
								icon={ plus }
								accessibleWhenDisabled
								disabled={
									question.answers.length >=
									QUIZ_LIMITS.maxAnswers
								}
								onClick={ onAddAnswer }
								__next40pxDefaultSize
							>
								{ sprintf(
									/* translators: %s: Question name. */
									__(
										'Add answer to %s',
										'productboxes-mix-and-match-box-builder'
									),
									title
								) }
							</Button>
						</div>
					</VStack>
				</CardBody>
			</Card>
		</li>
	);
}

/**
 * The questions of a quiz: a card for each question with its answers, what each answer matches
 * and its price band. Questions and answers can be added, removed and moved.
 *
 * @param {Object}   props
 * @param {Object}   props.draft    The draft.
 * @param {Object}   props.errors   Messages keyed by field path.
 * @param {Function} props.dispatch Editor dispatch.
 */
export default function QuizBuilder( { draft, errors, dispatch } ) {
	const quiz = quizOf( draft.config );
	const catalog = useTermCatalog();
	const apply = ( next ) =>
		dispatch( {
			type: 'patch',
			values: {
				'quiz.questions': next.questions,
				'quiz.pins': next.pins,
			},
		} );
	const atLimit = quiz.questions.length >= QUIZ_LIMITS.maxQuestions;

	return (
		<VStack spacing={ 4 } className="mmbb-editor__pane mmbb-quiz">
			<Text variant="muted">
				{ __(
					'Shoppers answer one question at a time. Each answer narrows the products they are shown. A question needs a title and two answers with a label, or shoppers are not asked it.',
					'productboxes-mix-and-match-box-builder'
				) }
			</Text>
			{ errors[ 'quiz.questions' ] ? (
				<Notice status="error" isDismissible={ false }>
					{ errors[ 'quiz.questions' ] }
				</Notice>
			) : null }
			<ol className="mmbb-quiz__questions">
				{ quiz.questions.map( ( question, qi ) => (
					<QuestionCard
						key={ question.id }
						question={ question }
						index={ qi }
						count={ quiz.questions.length }
						errors={ errors }
						catalog={ catalog }
						onSet={ ( path, value ) =>
							dispatch( {
								type: 'set',
								path: 'quiz.questions.' + qi + '.' + path,
								value,
							} )
						}
						onMove={ ( to ) =>
							apply( moveQuizQuestion( quiz, qi, to ) )
						}
						onRemove={ () =>
							apply( removeQuizQuestion( quiz, qi ) )
						}
						onAddAnswer={ () => apply( addQuizAnswer( quiz, qi ) ) }
						onMoveAnswer={ ( from, to ) =>
							apply( moveQuizAnswer( quiz, qi, from, to ) )
						}
						onRemoveAnswer={ ( ai ) =>
							apply( removeQuizAnswer( quiz, qi, ai ) )
						}
					/>
				) ) }
			</ol>
			<div>
				<Button
					variant="primary"
					icon={ plus }
					accessibleWhenDisabled
					disabled={ atLimit }
					onClick={ () => apply( addQuizQuestion( quiz ) ) }
					__next40pxDefaultSize
				>
					{ __(
						'Add question',
						'productboxes-mix-and-match-box-builder'
					) }
				</Button>
			</div>
			{ atLimit ? (
				<Text variant="muted">
					{ sprintf(
						/* translators: %d: Most questions a quiz can have. */
						__(
							'A quiz can have up to %d questions.',
							'productboxes-mix-and-match-box-builder'
						),
						QUIZ_LIMITS.maxQuestions
					) }
				</Text>
			) : null }
		</VStack>
	);
}
