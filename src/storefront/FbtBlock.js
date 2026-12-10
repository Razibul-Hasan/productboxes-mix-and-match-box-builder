import { useId, useMemo, useState } from '@wordpress/element';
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
import { tierLabel } from '../shared/tiers';
import { track } from './track';

/**
 * The discount as the nudge words it: "10%" or "$5.00". A box price reads as its tier label.
 *
 * @param {Object}   tier        { discount_type, value }.
 * @param {Function} formatMoney Formats minor units.
 * @param {Function} convert     Converts a store-currency number to minor units.
 * @return {string} Wording, '' when the tier has no readable value.
 */
function saving( tier, formatMoney, convert ) {
	const value = Number( tier.value );
	if ( ! Number.isFinite( value ) || value <= 0 ) {
		return '';
	}
	if ( tier.discount_type === 'percent' ) {
		return `${ value }%`;
	}
	if ( tier.discount_type === 'fixed_amount' ) {
		return formatMoney( convert( value ) );
	}
	return tierLabel( tier, formatMoney, convert );
}

/**
 * The line under the rows: what one more item would save, and what the picks save now.
 *
 * @param {Object}   result      Quote.
 * @param {Function} formatMoney Formats minor units.
 * @param {Function} convert     Converts a store-currency number to minor units.
 * @return {string} Message, or '' when no discount is in play.
 */
function nudge( result, formatMoney, convert ) {
	const parts = [];
	const next = result.next ? saving( result.next, formatMoney, convert ) : '';
	if ( next ) {
		const more = result.next.needed;
		parts.push(
			result.next.discount_type === 'box_price'
				? sprintf(
						/* translators: 1: Number of items to add, 2: Price label, for example "$9.00 box". */
						_n(
							'Add %1$d more for a %2$s',
							'Add %1$d more for a %2$s',
							more,
							'productboxes-mix-and-match-box-builder'
						),
						more,
						next
				  )
				: sprintf(
						/* translators: 1: Number of items to add, 2: Discount, for example "10%". */
						_n(
							'Add %1$d more to save %2$s',
							'Add %1$d more to save %2$s',
							more,
							'productboxes-mix-and-match-box-builder'
						),
						more,
						next
				  )
		);
	}
	const now =
		result.valid && result.tier
			? saving( result.tier, formatMoney, convert )
			: '';
	if ( now ) {
		parts.push(
			sprintf(
				/* translators: %s: Discount the picked items get now, for example "5%". */
				__( 'saving %s now', 'productboxes-mix-and-match-box-builder' ),
				now
			)
		);
	}
	return parts.join( ' · ' );
}

function Name( { row } ) {
	return row.url ? (
		<a className="mmbb-fbt__name" href={ row.url }>
			{ row.name }
		</a>
	) : (
		<span className="mmbb-fbt__name">{ row.name }</span>
	);
}

function Prices( { row } ) {
	return (
		<PricePair
			total={ row.price }
			compareAt={ row.compare_at > row.price ? row.compare_at : null }
		/>
	);
}

/**
 * Frequently bought together: the page's own product, then ticked suggestions with a
 * discount that grows with every item.
 *
 * @param {Object}   props
 * @param {Object}   props.payload  Storefront payload.
 * @param {Object}   props.env      Environment from createEnv().
 * @param {number}   props.decimals Currency decimals.
 * @param {Function} props.convert  Converts a store-currency number to minor units.
 * @param {boolean}  props.narrow   Stacked rows and a full-width button.
 * @param {boolean}  props.busy     Adding to the cart.
 * @param {boolean}  props.preview  Editor preview: add to cart is off.
 * @param {string}   props.error    Message from a failed add to cart.
 * @param {Function} props.onSubmit Called with (rows, anchorProductId) to add the picks to the cart.
 */
export default function FbtBlock( {
	payload,
	env,
	decimals,
	convert,
	narrow,
	busy,
	preview,
	error,
	onSubmit,
} ) {
	const formatMoney = useMoney();
	const titleId = useId();
	const { config } = payload;
	const fbt = config.fbt || {};
	const max = Math.min( 4, Math.max( 1, Number( fbt.max ) || 3 ) );

	const anchor = env.products[ fbt.anchor ] || env.list[ 0 ];
	const suggestions = useMemo(
		() => env.list.filter( ( row ) => row !== anchor ).slice( 0, max ),
		[ env.list, anchor, max ]
	);

	// Suggestions start ticked. A sold-out row can't be ticked.
	const [ picked, setPicked ] = useState( () =>
		suggestions
			.filter( ( row ) => row.stock !== 0 )
			.map( ( row ) => row.id )
	);

	if ( ! anchor ) {
		// Shoppers never see an empty block. The editor's preview explains why it is empty.
		return preview ? (
			<p className="mmbb-fbt mmbb-fbt__empty">
				{ __(
					'Add an in-stock product to your store to preview this. The suggestions show on its product page.',
					'productboxes-mix-and-match-box-builder'
				) }
			</p>
		) : null;
	}

	const chosen = suggestions.filter( ( row ) => picked.includes( row.id ) );
	const lines = [ anchor, ...chosen ];
	const count = lines.length;

	// A fbt discount is a tier ladder over the item count, so it prices exactly like a tiered mix.
	const result = quote(
		{
			...config,
			type: 'tiered',
			box: { ...config.box, capacity: max + 1, min_items: 1 },
		},
		lines.map( ( row ) => ( {
			product_id: row.product_id,
			variation_id: row.variation_id,
			qty: 1,
			unit_price_minor: row.price,
		} ) ),
		{ decimals }
	);
	const subtotal = result.subtotal;
	const total = result.total;
	const message = nudge( result, formatMoney, convert );
	const anchorOut = anchor.stock === 0;

	function toggle( row, on ) {
		setPicked( ( current ) =>
			on
				? [ ...current, row.id ]
				: current.filter( ( id ) => id !== row.id )
		);
		if ( on ) {
			track( 'add_item', {
				tracking: payload.tracking,
				campaignId: payload.id,
				productId: row.id,
			} );
		}
	}

	function submit() {
		if ( preview || busy || anchorOut ) {
			return;
		}
		onSubmit(
			lines.map( ( row ) => ( {
				product_id: row.product_id,
				variation_id: row.variation_id,
				qty: 1,
			} ) ),
			anchor.product_id
		);
	}

	return (
		<section
			className={ `mmbb-fbt${ narrow ? ' is-narrow' : '' }` }
			aria-labelledby={ titleId }
		>
			<h3 id={ titleId } className="mmbb-fbt__title">
				{ fbt.title ||
					__(
						'Frequently bought together',
						'productboxes-mix-and-match-box-builder'
					) }
			</h3>
			<ul className="mmbb-fbt__list">
				<li className="mmbb-fbt__row is-anchor">
					<span className="mmbb-fbt__lead" aria-hidden="true" />
					<span className="mmbb-fbt__thumb">
						<Media image={ anchor.image || undefined } name="" />
					</span>
					<div className="mmbb-fbt__info">
						<span className="mmbb-fbt__tag">
							{ __(
								'This item',
								'productboxes-mix-and-match-box-builder'
							) }
						</span>
						<span className="mmbb-fbt__name">{ anchor.name }</span>
						{ anchor.meta ? (
							<span className="mmbb-fbt__meta">
								{ anchor.meta }
							</span>
						) : null }
					</div>
					<div className="mmbb-fbt__price">
						<Prices row={ anchor } />
					</div>
				</li>
				{ suggestions.map( ( row ) => {
					const out = row.stock === 0;
					const on = picked.includes( row.id );
					return (
						<li
							key={ row.id }
							className={ `mmbb-fbt__row${
								on ? '' : ' is-off'
							}` }
						>
							<span className="mmbb-fbt__lead">
								<Checkbox
									checked={ on }
									disabled={ out }
									aria-label={ sprintf(
										/* translators: %s: Product name. */
										__(
											'Include %s',
											'productboxes-mix-and-match-box-builder'
										),
										row.name
									) }
									onChange={ ( next ) => toggle( row, next ) }
								/>
							</span>
							<span className="mmbb-fbt__thumb">
								<Media
									image={ row.image || undefined }
									name=""
								/>
							</span>
							<div className="mmbb-fbt__info">
								<Name row={ row } />
								{ row.meta ? (
									<span className="mmbb-fbt__meta">
										{ row.meta }
									</span>
								) : null }
							</div>
							<div className="mmbb-fbt__price">
								{ out ? (
									<Badge>
										{ __(
											'Sold out',
											'productboxes-mix-and-match-box-builder'
										) }
									</Badge>
								) : (
									<Prices row={ row } />
								) }
							</div>
						</li>
					);
				} ) }
			</ul>
			<div className="mmbb-fbt__footer">
				<div className="mmbb-fbt__summary" aria-live="polite">
					{ message ? (
						<p className="mmbb-fbt__msg">{ message }</p>
					) : null }
					<PricePair
						size="lg"
						total={ total }
						compareAt={ result.discount > 0 ? subtotal : null }
					/>
				</div>
				<Button
					variant="max"
					size="lg"
					fullWidth={ narrow }
					loading={ busy }
					disabled={ anchorOut || ! result.valid }
					// The preview shows the button as shoppers see it, in the box's colours; the click does nothing there.
					onClick={ submit }
				>
					{ sprintf(
						/* translators: %d: Number of items. */
						_n(
							'Add %d item to cart',
							'Add %d items to cart',
							count,
							'productboxes-mix-and-match-box-builder'
						),
						count
					) }
				</Button>
				{ preview ? (
					<p className="mmbb-fbt__foot">
						{ __(
							'Add to cart is turned off in the editor.',
							'productboxes-mix-and-match-box-builder'
						) }
					</p>
				) : null }
				{ error ? (
					<div role="alert">
						<Notice tone="critical">{ error }</Notice>
					</div>
				) : null }
			</div>
		</section>
	);
}
