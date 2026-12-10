import { useId, useLayoutEffect, useRef, useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import {
	Badge,
	Button,
	Icon,
	Notice,
	PricePair,
	SegmentedControl,
	SelectField,
	useMoney,
} from '../components';
import Media from '../components/Media';
import { tierLabel } from '../shared/tiers';
import { curatedRows, rowIsOn } from './state';

// Two 320px columns and the gap between them: below this the photo sits above the list.
const SPLIT_FROM = 672;

/**
 * Whether the set has room for the photo beside the list. Measures the set itself, since a
 * template can put it in a column much narrower than the builder.
 *
 * @param {Object} ref React ref of the set.
 * @return {boolean} True when the photo and the list fit side by side.
 */
function useSideBySide( ref ) {
	const [ split, setSplit ] = useState( true );
	useLayoutEffect( () => {
		const element = ref.current;
		if ( ! element ) {
			return undefined;
		}
		const measure = () => {
			const width = element.getBoundingClientRect().width;
			if ( width > 0 ) {
				setSplit( width >= SPLIT_FROM );
			}
		};
		measure();
		if ( typeof window.ResizeObserver !== 'function' ) {
			window.addEventListener( 'resize', measure );
			return () => window.removeEventListener( 'resize', measure );
		}
		const observer = new window.ResizeObserver( measure );
		observer.observe( element );
		return () => observer.disconnect();
	}, [ ref ] );
	return split;
}

const PILLS_MAX = 4;

/**
 * The wording for the discount of the full set while it is still out of reach,
 * for example "save 10%". A box price reads as a price instead.
 *
 * @param {Object}   next        { discount_type, value }.
 * @param {Function} formatMoney Formats minor units.
 * @param {Function} convert     Converts a store-currency number to minor units.
 * @return {string} Message, or '' when the discount has no readable value.
 */
function nudge( next, formatMoney, convert ) {
	const value = Number( next.value );
	if ( ! Number.isFinite( value ) || value <= 0 ) {
		return '';
	}
	if ( next.discount_type === 'box_price' ) {
		return sprintf(
			/* translators: %s: Price of the whole set with currency. */
			__(
				'Take the full set for %s',
				'productboxes-mix-and-match-box-builder'
			),
			formatMoney( convert( value ) )
		);
	}
	return sprintf(
		/* translators: %s: Amount the shopper saves, for example "10%" or "$5.00". */
		__(
			'Take the full set to save %s',
			'productboxes-mix-and-match-box-builder'
		),
		next.discount_type === 'percent'
			? `${ value }%`
			: formatMoney( convert( value ) )
	);
}

// A switch is a real checkbox with role="switch", so keyboards and screen readers get it for free.
function RowSwitch( { name, on, locked, disabled, onChange, describedBy } ) {
	const id = useId();
	return (
		<label
			htmlFor={ id }
			className={ `mmbb-curated__switch${ on ? ' is-on' : '' }${
				locked ? ' is-locked' : ''
			}${ disabled ? ' is-disabled' : '' }` }
		>
			<input
				id={ id }
				type="checkbox"
				role="switch"
				checked={ on }
				aria-checked={ on }
				disabled={ locked || disabled }
				aria-describedby={ describedBy }
				onChange={ ( event ) => onChange( event.target.checked ) }
			/>
			<span className="mmbb-curated__track" aria-hidden="true">
				<span className="mmbb-curated__knob">
					{ locked ? (
						<Icon name="lock" size={ 12 } strokeWidth={ 2.5 } />
					) : null }
				</span>
			</span>
			<span className="mmbb-sr">
				{ sprintf(
					/* translators: %s: Product name. */
					__(
						'Include %s',
						'productboxes-mix-and-match-box-builder'
					),
					name
				) }
			</span>
		</label>
	);
}

function optionLabel( option ) {
	const label = option.meta || option.name;
	return option.stock === 0
		? sprintf(
				/* translators: %s: Option name, for example "50ml". */
				__( '%s (sold out)', 'productboxes-mix-and-match-box-builder' ),
				label
		  )
		: label;
}

function Row( {
	row,
	state,
	env,
	focused,
	onFocus,
	onToggle,
	onPick,
	narrow,
} ) {
	const formatMoney = useMoney();
	const tagId = useId();
	const chosen = env.products[ state.choice[ row.productId ] ];
	const name = row.options[ 0 ].name;
	const on = rowIsOn( row, state.items );
	const allOut = row.options.every( ( option ) => option.stock === 0 );
	const out = chosen.stock === 0;
	const choose = sprintf(
		/* translators: %s: Product name. */
		__(
			'Choose an option for %s',
			'productboxes-mix-and-match-box-builder'
		),
		name
	);
	let picker = null;
	if ( row.options.length > PILLS_MAX ) {
		picker = (
			<SelectField
				aria-label={ choose }
				value={ chosen.id }
				onChange={ ( event ) =>
					onPick( row, Number( event.target.value ) )
				}
				options={ row.options.map( ( option ) => ( {
					value: option.id,
					label: optionLabel( option ),
					disabled: option.stock === 0,
				} ) ) }
			/>
		);
	} else if ( row.options.length > 1 ) {
		picker = (
			<SegmentedControl
				size="sm"
				label={ choose }
				value={ chosen.id }
				onChange={ ( id ) => onPick( row, id ) }
				options={ row.options.map( ( option ) => ( {
					value: option.id,
					label: optionLabel( option ),
					disabled: option.stock === 0,
				} ) ) }
			/>
		);
	}

	return (
		<li
			className={ `mmbb-curated__row${ on ? '' : ' is-off' }${
				focused && ! narrow ? ' is-focused' : ''
			}${ allOut ? ' is-sold-out' : '' }` }
		>
			<button
				type="button"
				className="mmbb-curated__thumb"
				aria-label={ sprintf(
					/* translators: %s: Product name. */
					__( 'Show %s', 'productboxes-mix-and-match-box-builder' ),
					name
				) }
				aria-pressed={ narrow ? undefined : focused }
				onClick={ () => onFocus( row.productId ) }
			>
				<Media image={ chosen.image || undefined } name="" />
			</button>
			<div className="mmbb-curated__info">
				<p className="mmbb-curated__name">
					{ name }
					{ row.required ? (
						<Badge tone="brand" className="mmbb-curated__tag">
							<span id={ tagId }>
								{ __(
									'Required',
									'productboxes-mix-and-match-box-builder'
								) }
							</span>
						</Badge>
					) : null }
				</p>
				{ row.options.length === 1 && chosen.meta ? (
					<p className="mmbb-curated__meta">{ chosen.meta }</p>
				) : null }
				{ picker }
			</div>
			<div className="mmbb-curated__side">
				{ out ? (
					<Badge>
						{ __(
							'Sold out',
							'productboxes-mix-and-match-box-builder'
						) }
					</Badge>
				) : (
					<span className="mmbb-curated__price">
						{ formatMoney( chosen.price ) }
					</span>
				) }
				<RowSwitch
					name={ name }
					on={ on }
					locked={ row.required && on }
					disabled={ out }
					describedBy={ row.required ? tagId : undefined }
					onChange={ ( next ) => onToggle( row, next ) }
				/>
			</div>
		</li>
	);
}

/**
 * The Curated set view: one row per product of the set, a switch on each, and a
 * footer that shows the full-set price.
 *
 * @param {Object}   props
 * @param {Object}   props.env      Environment from createEnv().
 * @param {Object}   props.state    Builder state.
 * @param {Object}   props.result   Quote from priceBox().
 * @param {number}   props.subtotal Price of the picks before the discount, in minor units.
 * @param {number}   props.total    Price to pay, in minor units.
 * @param {boolean}  props.narrow   One column, no big image, sticky footer.
 * @param {boolean}  props.busy     Adding to the cart.
 * @param {boolean}  props.preview  Editor preview: add to cart is off.
 * @param {boolean}  props.editing  Editing a box from the cart.
 * @param {string}   props.ctaLabel Owner's button label, used when the full set is taken.
 * @param {Function} props.convert  Converts a store-currency number to minor units.
 * @param {Function} props.onToggle Called with (row, on).
 * @param {Function} props.onPick   Called with (row, optionId).
 * @param {Function} props.onSubmit Adds the set to the cart.
 * @param {Node}     props.children Extras shown above the footer (gift options, errors).
 */
export default function CuratedSet( {
	env,
	state,
	result,
	subtotal,
	total,
	narrow,
	busy,
	preview,
	editing,
	ctaLabel,
	convert,
	onToggle,
	onPick,
	onSubmit,
	children,
} ) {
	const rootRef = useRef( null );
	const split = useSideBySide( rootRef );
	let layoutClass = ' is-stacked';
	if ( narrow ) {
		layoutClass = ' is-narrow';
	} else if ( split ) {
		layoutClass = ' is-split';
	}
	const formatMoney = useMoney();
	const rows = curatedRows( env );
	const [ focusId, setFocusId ] = useState( null );
	const focusRow =
		rows.find( ( row ) => row.productId === focusId ) || rows[ 0 ];
	const focusOption = focusRow
		? env.products[ state.choice[ focusRow.productId ] ]
		: null;

	const count = state.items.length;
	const setSize = Number( env.config.curated.set_size ) || 0;
	const unavailable = rows.some( ( row ) =>
		row.options.every( ( option ) => option.stock === 0 )
	);
	const fullSet = result.valid && Boolean( result.tier ) && ! unavailable;

	let message = '';
	if ( fullSet ) {
		const label = tierLabel( result.tier, formatMoney, convert );
		message = label
			? sprintf(
					/* translators: %s: Discount label, for example "10% off". */
					__(
						'Full set · %s',
						'productboxes-mix-and-match-box-builder'
					),
					label
			  )
			: __( 'Full set', 'productboxes-mix-and-match-box-builder' );
	} else if ( count > 0 && result.valid && result.next && ! unavailable ) {
		message = nudge( result.next, formatMoney, convert );
	}

	let label;
	if ( count === 0 ) {
		label = __(
			'Choose at least one item',
			'productboxes-mix-and-match-box-builder'
		);
	} else if ( editing ) {
		label = __(
			'Update your box',
			'productboxes-mix-and-match-box-builder'
		);
	} else if ( fullSet ) {
		label =
			ctaLabel ||
			__(
				'Add the set to cart',
				'productboxes-mix-and-match-box-builder'
			);
	} else {
		label = sprintf(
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

	const footer = (
		<div
			className={ `mmbb-curated__footer${ narrow ? ' is-sticky' : '' }` }
		>
			<div className="mmbb-curated__summary" aria-live="polite">
				{ message ? (
					<p className="mmbb-curated__msg">{ message }</p>
				) : null }
				{ count > 0 ? (
					<PricePair
						size="lg"
						total={ total }
						compareAt={ result.discount > 0 ? subtotal : null }
					/>
				) : null }
			</div>
			<Button
				variant="max"
				size="lg"
				fullWidth={ narrow }
				loading={ busy }
				disabled={ count === 0 || ! result.valid }
				// The preview shows the button as shoppers see it, in the box's colours; the click does nothing there.
				onClick={ onSubmit }
			>
				{ label }
			</Button>
			{ preview ? (
				<p className="mmbb-curated__foot">
					{ __(
						'Add to cart is turned off in the editor.',
						'productboxes-mix-and-match-box-builder'
					) }
				</p>
			) : null }
		</div>
	);

	return (
		<div ref={ rootRef } className={ `mmbb-curated${ layoutClass }` }>
			{ ! narrow && focusOption ? (
				<figure className="mmbb-curated__stage">
					<div className="mmbb-curated__image">
						<Media
							key={ focusOption.id }
							image={ focusOption.image || undefined }
							name={ focusOption.name }
						/>
					</div>
					<figcaption className="mmbb-curated__caption">
						{ focusOption.name }
						{ focusOption.meta ? (
							<span> · { focusOption.meta }</span>
						) : null }
					</figcaption>
				</figure>
			) : null }
			<div className="mmbb-curated__panel">
				<section className="mmbb-curated__card">
					<header className="mmbb-curated__head">
						<h3 className="mmbb-builder__subhead">
							{ __(
								'Your set',
								'productboxes-mix-and-match-box-builder'
							) }
						</h3>
						<p className="mmbb-curated__count">
							{ sprintf(
								/* translators: 1: Items in the set, 2: Items the full set holds. */
								__(
									'%1$d of %2$d selected',
									'productboxes-mix-and-match-box-builder'
								),
								count,
								setSize
							) }
						</p>
					</header>
					{ unavailable ? (
						<Notice tone="warning">
							{ __(
								'The full set isn’t available right now.',
								'productboxes-mix-and-match-box-builder'
							) }
						</Notice>
					) : null }
					<ul className="mmbb-curated__list">
						{ rows.map( ( row ) => (
							<Row
								key={ row.productId }
								row={ row }
								env={ env }
								state={ state }
								narrow={ narrow }
								focused={ focusRow === row }
								onFocus={ setFocusId }
								onToggle={ ( entry, on ) => {
									setFocusId( entry.productId );
									onToggle( entry, on );
								} }
								onPick={ ( entry, id ) => {
									setFocusId( entry.productId );
									onPick( entry, id );
								} }
							/>
						) ) }
					</ul>
					{ children }
					{ narrow ? null : footer }
				</section>
				{ narrow ? footer : null }
			</div>
		</div>
	);
}
