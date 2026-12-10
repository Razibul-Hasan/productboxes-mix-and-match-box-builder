import { __, sprintf } from '@wordpress/i18n';
import {
	Button,
	PanelBody,
	SelectControl,
	TextControl,
} from '@wordpress/components';
import { plus, trash } from '@wordpress/icons';
import { useMoney } from '../../components';
import { toMinor } from '../../shared/pricing';
import { useAdmin } from '../context';
import {
	InputControlPrefixWrapper,
	InputControlSuffixWrapper,
	Text,
	ToggleGroupControl,
	ToggleGroupControlOption,
	VStack,
} from '../components/wp';
import { NumberField, tierLabel, useOpenOnError } from './fields';
import ProductIdPicker from './ProductIdPicker';
import { QUIZ_LIMITS, quizOf } from './state';

const SIZES = [ 1, 2, 3, 4, 5, 6 ];

// A short name for an answer in a menu: its label, or its place while it has none.
function answerName( answer, index ) {
	return (
		String( answer.label ).trim() ||
		sprintf(
			/* translators: %d: Answer number. */
			__( 'Answer %d', 'productboxes-mix-and-match-box-builder' ),
			index + 1
		)
	);
}

function questionName( question, index ) {
	return (
		String( question.text ).trim() ||
		sprintf(
			/* translators: %d: Question number. */
			__( 'Question %d', 'productboxes-mix-and-match-box-builder' ),
			index + 1
		)
	);
}

/**
 * Pins keep one answer per question, in the order of the questions. The answer a pin has for a
 * question, or '' when it has none.
 *
 * @param {Object} pin      { answers, ids }.
 * @param {Object} question A quiz question.
 * @return {string} Answer id or ''.
 */
export function pinAnswerFor( pin, question ) {
	const match = question.answers.find( ( answer ) =>
		pin.answers.includes( answer.id )
	);
	return match ? match.id : '';
}

/**
 * The answer ids of a pin after one question's answer changes, in the order of the questions.
 *
 * @param {Object[]} questions Quiz questions.
 * @param {Object}   pin       { answers, ids }.
 * @param {number}   index     Question that changes.
 * @param {string}   answerId  New answer id, or '' for none.
 * @return {string[]} Answer ids.
 */
export function pinAnswers( questions, pin, index, answerId ) {
	return questions
		.map( ( question, i ) =>
			i === index ? answerId : pinAnswerFor( pin, question )
		)
		.filter( Boolean );
}

// One fixed result: the answer for each question, and the products shown for that combination.
function PinEditor( { pin, index, questions, dispatch, onRemove } ) {
	const complete =
		questions.length > 0 &&
		questions.every( ( question ) => pinAnswerFor( pin, question ) );
	const title = sprintf(
		/* translators: %d: Number of the fixed result. */
		__( 'Fixed result %d', 'productboxes-mix-and-match-box-builder' ),
		index + 1
	);
	const summary = questions
		.map( ( question ) => {
			const id = pinAnswerFor( pin, question );
			const at = question.answers.findIndex( ( a ) => a.id === id );
			return id ? answerName( question.answers[ at ], at ) : '…';
		} )
		.join( ' · ' );
	const base = 'quiz.pins.' + index;

	return (
		<PanelBody
			title={ title + ': ' + summary }
			initialOpen={ ! pin.ids.length }
		>
			<VStack spacing={ 4 }>
				{ questions.map( ( question, qi ) => (
					<SelectControl
						key={ question.id }
						label={ sprintf(
							/* translators: 1: Question, 2: Number of the fixed result. */
							__(
								'%1$s (fixed result %2$d)',
								'productboxes-mix-and-match-box-builder'
							),
							questionName( question, qi ),
							index + 1
						) }
						value={ pinAnswerFor( pin, question ) }
						options={ [
							{
								value: '',
								label: __(
									'Choose an answer',
									'productboxes-mix-and-match-box-builder'
								),
							},
							...question.answers.map( ( answer, ai ) => ( {
								value: answer.id,
								label: answerName( answer, ai ),
							} ) ),
						] }
						onChange={ ( value ) =>
							dispatch( {
								type: 'set',
								path: base + '.answers',
								value: pinAnswers( questions, pin, qi, value ),
							} )
						}
						__next40pxDefaultSize
						__nextHasNoMarginBottom
					/>
				) ) }
				{ ! complete ? (
					<Text variant="muted" role="status">
						{ __(
							'Pick an answer for every question, or this result is never used.',
							'productboxes-mix-and-match-box-builder'
						) }
					</Text>
				) : null }
				<ProductIdPicker
					label={ sprintf(
						/* translators: %d: Number of the fixed result. */
						__(
							'Search products for fixed result %d',
							'productboxes-mix-and-match-box-builder'
						),
						index + 1
					) }
					ids={ pin.ids }
					onChange={ ( ids ) =>
						dispatch( {
							type: 'set',
							path: base + '.ids',
							value: ids,
						} )
					}
					simpleOnly
					ordered
					max={ QUIZ_LIMITS.maxPinProducts }
				/>
				<div>
					<Button
						variant="tertiary"
						isDestructive
						icon={ trash }
						onClick={ onRemove }
					>
						{ sprintf(
							/* translators: %d: Number of the fixed result. */
							__(
								'Remove fixed result %d',
								'productboxes-mix-and-match-box-builder'
							),
							index + 1
						) }
					</Button>
				</div>
			</VStack>
		</PanelBody>
	);
}

/**
 * The Result panel of a quiz: how many products the result holds, the full-set discount, the
 * products that fill any gap, the intro line, and the fixed results for exact answers.
 *
 * @param {Object}   props
 * @param {Object}   props.draft    The draft.
 * @param {Object}   props.errors   Messages keyed by field path.
 * @param {Function} props.dispatch Editor dispatch.
 */
export default function QuizResult( { draft, errors, dispatch } ) {
	const { money } = useAdmin();
	const formatMoney = useMoney();
	const decimals = Number.isInteger( money.decimals ) ? money.decimals : 2;
	const quiz = quizOf( draft.config );
	const kind = quiz.discount_type;
	const panel = useOpenOnError( errors, [ 'quiz.' ], true );
	const set = ( path, value ) => dispatch( { type: 'set', path, value } );
	const label = tierLabel(
		{ discount_type: kind, value: quiz.value },
		formatMoney,
		( amount ) => toMinor( amount, decimals )
	);
	const addPin = () =>
		set( 'quiz.pins', [ ...quiz.pins, { answers: [], ids: [] } ] );

	return (
		<>
			<PanelBody
				title={ __(
					'Result',
					'productboxes-mix-and-match-box-builder'
				) }
				{ ...panel }
			>
				<VStack spacing={ 5 }>
					<SelectControl
						label={ __(
							'Products in the result',
							'productboxes-mix-and-match-box-builder'
						) }
						help={ __(
							'How many products shoppers get as their set.',
							'productboxes-mix-and-match-box-builder'
						) }
						value={ String( quiz.size ) }
						options={ SIZES.map( ( n ) => ( {
							value: String( n ),
							label: String( n ),
						} ) ) }
						onChange={ ( value ) =>
							set( 'quiz.size', Number( value ) )
						}
						__next40pxDefaultSize
						__nextHasNoMarginBottom
					/>
					<ToggleGroupControl
						label={ __(
							'Discount type',
							'productboxes-mix-and-match-box-builder'
						) }
						isBlock
						value={ kind }
						onChange={ ( value ) =>
							set( 'quiz.discount_type', value )
						}
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					>
						<ToggleGroupControlOption
							value="percent"
							label={ __(
								'Percent',
								'productboxes-mix-and-match-box-builder'
							) }
						/>
						<ToggleGroupControlOption
							value="fixed_amount"
							label={ __(
								'Amount off',
								'productboxes-mix-and-match-box-builder'
							) }
						/>
					</ToggleGroupControl>
					<NumberField
						label={ __(
							'Taking the full set saves',
							'productboxes-mix-and-match-box-builder'
						) }
						prefix={
							kind === 'percent' ? undefined : (
								<InputControlPrefixWrapper>
									{ money.symbol || '' }
								</InputControlPrefixWrapper>
							)
						}
						suffix={
							kind === 'percent' ? (
								<InputControlSuffixWrapper>
									%
								</InputControlSuffixWrapper>
							) : undefined
						}
						value={ quiz.value }
						error={ errors[ 'quiz.value' ] }
						help={ __(
							'Shoppers get this only when they take every product in the result.',
							'productboxes-mix-and-match-box-builder'
						) }
						onChange={ ( value ) => set( 'quiz.value', value ) }
					/>
					{ label ? (
						<Text variant="muted">
							{ sprintf(
								/* translators: %s: What shoppers see, such as "10% off". */
								__(
									'Shoppers see: %s',
									'productboxes-mix-and-match-box-builder'
								),
								label
							) }
						</Text>
					) : null }
					<TextControl
						label={ __(
							'Intro line',
							'productboxes-mix-and-match-box-builder'
						) }
						placeholder={ __(
							'A few quick questions, then a set picked from your answers.',
							'productboxes-mix-and-match-box-builder'
						) }
						help={ __(
							'Shown under each question. Leave empty for the standard line.',
							'productboxes-mix-and-match-box-builder'
						) }
						value={ quiz.intro }
						maxLength={ QUIZ_LIMITS.text }
						onChange={ ( value ) => set( 'quiz.intro', value ) }
						__next40pxDefaultSize
						__nextHasNoMarginBottom
					/>
				</VStack>
			</PanelBody>

			<PanelBody
				title={ __(
					'Fallback products',
					'productboxes-mix-and-match-box-builder'
				) }
				initialOpen
			>
				<VStack spacing={ 3 }>
					<Text variant="muted">
						{ __(
							'Used to fill gaps so the result is never empty.',
							'productboxes-mix-and-match-box-builder'
						) }
					</Text>
					<ProductIdPicker
						label={ __(
							'Search fallback products',
							'productboxes-mix-and-match-box-builder'
						) }
						ids={ quiz.fallback }
						onChange={ ( ids ) => set( 'quiz.fallback', ids ) }
						simpleOnly
						ordered
						max={ QUIZ_LIMITS.maxFallback }
					/>
				</VStack>
			</PanelBody>

			<PanelBody
				title={ __(
					'Fixed results',
					'productboxes-mix-and-match-box-builder'
				) }
				initialOpen={ quiz.pins.length > 0 }
			>
				<VStack spacing={ 4 }>
					<Text variant="muted">
						{ __(
							'Optional. For one exact set of answers, pick the products yourself instead of letting the quiz choose.',
							'productboxes-mix-and-match-box-builder'
						) }
					</Text>
					{ quiz.pins.map( ( pin, index ) => (
						<PinEditor
							key={ index }
							pin={ pin }
							index={ index }
							questions={ quiz.questions }
							dispatch={ dispatch }
							onRemove={ () =>
								set(
									'quiz.pins',
									quiz.pins.filter( ( p, i ) => i !== index )
								)
							}
						/>
					) ) }
					<div>
						<Button
							variant="secondary"
							icon={ plus }
							accessibleWhenDisabled
							disabled={
								quiz.questions.length === 0 ||
								quiz.pins.length >= QUIZ_LIMITS.maxPins
							}
							onClick={ addPin }
							__next40pxDefaultSize
						>
							{ __(
								'Add fixed result',
								'productboxes-mix-and-match-box-builder'
							) }
						</Button>
					</div>
					{ quiz.questions.length === 0 ? (
						<Text variant="muted">
							{ __(
								'Add questions first.',
								'productboxes-mix-and-match-box-builder'
							) }
						</Text>
					) : null }
				</VStack>
			</PanelBody>
		</>
	);
}
