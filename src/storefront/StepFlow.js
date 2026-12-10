import { useEffect, useRef, useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import {
	BoxPanel,
	BoxSummaryBar,
	Button,
	Checkbox,
	Notice,
	PricePair,
	Steps,
	TextField,
	useMoney,
} from '../components';
import Media from '../components/Media';
import Drawer from './Drawer';
import FreeGift from './FreeGift';
import NoteCard from './NoteCard';
import { MAX_GIFT_NAME } from './state';

const MAX_MESSAGE = 200;

/**
 * The box's picks grouped by product, in the order they were added.
 *
 * @param {Array} items Picks as { id, name, image, price }.
 * @return {Array} The picks with a qty each.
 */
function groupItems( items ) {
	const rows = [];
	items.forEach( ( item ) => {
		const found = rows.find( ( row ) => row.id === item.id );
		if ( found ) {
			found.qty += 1;
			return;
		}
		rows.push( { ...item, qty: 1 } );
	} );
	return rows;
}

/**
 * The step by step builder: pick a size, fill the box, write a gift note and
 * review. Only the steps the campaign needs are shown. The shared pieces (size
 * cards, the product grid, totals) come from the Builder so both flows agree.
 *
 * @param {Object}   props
 * @param {Object}   props.payload       Storefront payload.
 * @param {Object}   props.state         Builder state.
 * @param {Function} props.dispatch      Builder reducer dispatch.
 * @param {string}   props.template      Template slug.
 * @param {boolean}  props.narrow        Phone layout.
 * @param {boolean}  props.showPanel     Show the side panel.
 * @param {boolean}  props.showBar       Show the sticky bar.
 * @param {number}   props.capacity      Slots in the box.
 * @param {number}   props.minItems      Items needed to go on.
 * @param {number}   props.count         Items in the box.
 * @param {number}   props.over          Picks beyond the chosen size.
 * @param {Object}   props.result        Price quote.
 * @param {number}   props.subtotal      Subtotal in minor units.
 * @param {number}   props.total         Total in minor units.
 * @param {Function} props.convert       Store currency to minor units.
 * @param {Array}    props.boxItems      Picks as { id, name, image, price }.
 * @param {Array}    props.tiers         Discount ladder.
 * @param {boolean}  props.editing       A box edited from the cart.
 * @param {boolean}  props.preview       Editor preview: add to cart is off.
 * @param {boolean}  props.busy          Adding to the cart.
 * @param {string}   props.error         Add to cart error message.
 * @param {boolean}  props.drawerOpen    Phone drawer is open.
 * @param {Function} props.setDrawerOpen Opens or closes the drawer.
 * @param {boolean}  props.showSizes     More than one box size.
 * @param {*}        props.sizeControl   Box size cards.
 * @param {*}        props.overNotice    Over-size warning.
 * @param {string}   props.overLabel     Button text while over the size.
 * @param {*}        props.browse        Filters and product grid.
 * @param {Function} props.onSubmit      Adds the box to the cart.
 */
export default function StepFlow( {
	payload,
	state,
	dispatch,
	template,
	narrow,
	showPanel,
	showBar,
	capacity,
	minItems,
	count,
	over,
	result,
	subtotal,
	total,
	convert,
	boxItems,
	tiers,
	editing,
	preview,
	busy,
	error,
	drawerOpen,
	setDrawerOpen,
	showSizes,
	sizeControl,
	overNotice,
	overLabel,
	browse,
	onSubmit,
} ) {
	const formatMoney = useMoney();
	const { config, settings } = payload;
	const extras = config.extras || {};
	const note = extras.gift_note || {};
	const wrap = extras.gift_wrap || {};
	const showNames = Boolean( extras.gift_message && note.names );
	const hasNote = Boolean(
		extras.gift_message || wrap.enabled || note.hide_prices
	);

	const ids = [
		showSizes ? 'size' : null,
		'fill',
		hasNote ? 'note' : null,
		'review',
	].filter( Boolean );
	const fillIndex = ids.indexOf( 'fill' );
	const labels = {
		size: __( 'Box size', 'productboxes-mix-and-match-box-builder' ),
		fill: __( 'Fill your box', 'productboxes-mix-and-match-box-builder' ),
		note: __( 'Gift note', 'productboxes-mix-and-match-box-builder' ),
		review: __( 'Review', 'productboxes-mix-and-match-box-builder' ),
	};
	const headings = {
		size: __( 'Pick a box size', 'productboxes-mix-and-match-box-builder' ),
		fill: labels.fill,
		note: __(
			'Add a note to your gift',
			'productboxes-mix-and-match-box-builder'
		),
		review: __(
			'Review your box',
			'productboxes-mix-and-match-box-builder'
		),
	};

	// The box can go on once it has its minimum and nothing is over the size.
	const ready = count > 0 && count >= minItems && over === 0;

	const [ current, setCurrent ] = useState( editing ? 'review' : ids[ 0 ] );
	const [ furthest, setFurthest ] = useState( () =>
		Math.max( 0, ids.indexOf( editing ? 'review' : ids[ 0 ] ) )
	);
	const index = Math.max( 0, ids.indexOf( current ) );

	const rootRef = useRef( null );
	const headingRef = useRef( null );
	const started = useRef( false );

	function goTo( id ) {
		const next = ids.indexOf( id );
		if ( next < 0 ) {
			return;
		}
		setCurrent( id );
		setFurthest( ( value ) => Math.max( value, next ) );
	}

	// A box that is no longer ready (a smaller size, a removed pick) goes back to filling.
	useEffect( () => {
		if ( ! ready && ids.indexOf( current ) > fillIndex ) {
			setCurrent( 'fill' );
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ ready, current ] );

	// A new step: bring it into view and tell screen readers where they are.
	useEffect( () => {
		if ( ! started.current ) {
			started.current = true;
			return;
		}
		setDrawerOpen( false );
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
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ current ] );

	const next = () => goTo( ids[ index + 1 ] );
	const back = () => goTo( ids[ index - 1 ] );

	const gift = state.gift;
	// The button names where it goes: "Next: Gift note", never a bare Continue.
	const nextAfter = ( id ) =>
		sprintf(
			/* translators: %s: Name of the next step, such as Gift note. */
			__( 'Next: %s', 'productboxes-mix-and-match-box-builder' ),
			labels[ ids[ ids.indexOf( id ) + 1 ] ] || labels.review
		);
	const continueLabel = over > 0 ? overLabel : nextAfter( 'fill' );
	const compareAt = result.discount > 0 ? subtotal : null;

	const panel = (
		<BoxPanel
			variant={ template }
			size={ capacity }
			minItems={ minItems }
			items={ boxItems }
			tiers={ tiers }
			subtotal={ subtotal }
			total={ total }
			ctaLabel={ continueLabel }
			ctaDisabled={ ! ready }
			onCheckout={ next }
			onRemove={ ( at ) => dispatch( { type: 'removeAt', index: at } ) }
		>
			{ payload.freeGift ? (
				<div className="mmbb-builder__gift">
					<FreeGift
						gift={ payload.freeGift }
						count={ count }
						capacity={ capacity }
					/>
				</div>
			) : null }
		</BoxPanel>
	);

	function setGift( change ) {
		dispatch( { type: 'gift', gift: change } );
	}

	const left = MAX_MESSAGE - gift.message.length;
	const noteStep = (
		<div className="mmbb-flow__note">
			<div className="mmbb-flow__form">
				{ showNames ? (
					<div className="mmbb-flow__names">
						<TextField
							label={ __(
								'To',
								'productboxes-mix-and-match-box-builder'
							) }
							placeholder={ __(
								'Their name',
								'productboxes-mix-and-match-box-builder'
							) }
							maxLength={ MAX_GIFT_NAME }
							value={ gift.to }
							onChange={ ( event ) =>
								setGift( { to: event.target.value } )
							}
						/>
						<TextField
							label={ __(
								'From',
								'productboxes-mix-and-match-box-builder'
							) }
							placeholder={ __(
								'Your name',
								'productboxes-mix-and-match-box-builder'
							) }
							maxLength={ MAX_GIFT_NAME }
							value={ gift.from }
							onChange={ ( event ) =>
								setGift( { from: event.target.value } )
							}
						/>
					</div>
				) : null }
				{ extras.gift_message ? (
					<TextField
						label={ __(
							'Message',
							'productboxes-mix-and-match-box-builder'
						) }
						multiline
						rows={ 4 }
						maxLength={ MAX_MESSAGE }
						placeholder={ __(
							'Write a short note (optional)',
							'productboxes-mix-and-match-box-builder'
						) }
						help={ sprintf(
							/* translators: %d: Number of characters the shopper can still type. */
							_n(
								'%d character left',
								'%d characters left',
								left,
								'productboxes-mix-and-match-box-builder'
							),
							left
						) }
						value={ gift.message }
						onChange={ ( event ) =>
							setGift( { message: event.target.value } )
						}
					/>
				) : null }
				{ wrap.enabled ? (
					<Checkbox
						label={ __(
							'Make it a gift',
							'productboxes-mix-and-match-box-builder'
						) }
						description={
							wrap.fee > 0
								? sprintf(
										/* translators: %s: Gift wrap price with currency. */
										__(
											'Ribbon, card and no prices inside. Adds %s.',
											'productboxes-mix-and-match-box-builder'
										),
										formatMoney( convert( wrap.fee ) )
								  )
								: __(
										'Ribbon, card and no prices inside.',
										'productboxes-mix-and-match-box-builder'
								  )
						}
						checked={ gift.enabled }
						onChange={ ( enabled ) => setGift( { enabled } ) }
					/>
				) : null }
				{ note.hide_prices ? (
					<Checkbox
						label={ __(
							'Hide prices on the packing slip',
							'productboxes-mix-and-match-box-builder'
						) }
						checked={ gift.hide_prices }
						onChange={ ( hide ) =>
							setGift( { hide_prices: hide } )
						}
					/>
				) : null }
				<div className="mmbb-flow__actions">
					<Button onClick={ back }>
						{ __(
							'Back',
							'productboxes-mix-and-match-box-builder'
						) }
					</Button>
					<Button
						variant="max"
						iconRight="arrowRight"
						onClick={ next }
					>
						{ __(
							'Review box',
							'productboxes-mix-and-match-box-builder'
						) }
					</Button>
				</div>
			</div>
			{ extras.gift_message ? (
				<div className="mmbb-flow__preview">
					<NoteCard
						to={ gift.to }
						from={ gift.from }
						message={ gift.message }
					/>
				</div>
			) : null }
		</div>
	);

	const edit = ( id, label ) => (
		<Button
			variant="ghost"
			size="sm"
			className="mmbb-flow__edit"
			aria-label={ sprintf(
				/* translators: %s: What the shopper can change, for example "box size". */
				__( 'Edit %s', 'productboxes-mix-and-match-box-builder' ),
				label
			) }
			onClick={ () => goTo( id ) }
		>
			{ __( 'Edit', 'productboxes-mix-and-match-box-builder' ) }
		</Button>
	);

	const freeGift =
		payload.freeGift &&
		payload.freeGift.minItems <= capacity &&
		count >= payload.freeGift.minItems
			? payload.freeGift
			: null;
	const noteText = [ gift.to, gift.from, gift.message ].some( Boolean );
	const submitLabel =
		settings.ctaLabel ||
		( editing
			? __( 'Update your box', 'productboxes-mix-and-match-box-builder' )
			: __(
					'Add box to cart',
					'productboxes-mix-and-match-box-builder'
			  ) );

	const reviewStep = (
		<div className="mmbb-flow__review">
			<section
				className="mmbb-flow__items"
				aria-label={ __(
					'Your box',
					'productboxes-mix-and-match-box-builder'
				) }
			>
				<div className="mmbb-flow__itemshead">
					<h4>
						{ __(
							'In your box',
							'productboxes-mix-and-match-box-builder'
						) }
					</h4>
					{ edit(
						'fill',
						__( 'picks', 'productboxes-mix-and-match-box-builder' )
					) }
				</div>
				<ul className="mmbb-flow__lines">
					{ groupItems( boxItems ).map( ( item ) => (
						<li key={ item.id }>
							<span className="mmbb-flow__thumb">
								<Media image={ item.image } name="" />
							</span>
							<span className="mmbb-flow__name">
								{ item.name }
							</span>
							<span className="mmbb-flow__qty">
								{ sprintf(
									/* translators: %d: Quantity. */
									__(
										'× %d',
										'productboxes-mix-and-match-box-builder'
									),
									item.qty
								) }
							</span>
							<span className="mmbb-flow__price">
								{ formatMoney( item.price * item.qty ) }
							</span>
						</li>
					) ) }
					{ freeGift ? (
						<li className="is-free">
							<span
								className="mmbb-flow__thumb"
								aria-hidden="true"
							/>
							<span className="mmbb-flow__name">
								{ freeGift.name }
							</span>
							<span className="mmbb-flow__qty" />
							<span className="mmbb-flow__price">
								{ __(
									'Free',
									'productboxes-mix-and-match-box-builder'
								) }
							</span>
						</li>
					) : null }
				</ul>
			</section>

			<aside
				className="mmbb-panel mmbb-flow__summary"
				aria-label={ __(
					'Summary',
					'productboxes-mix-and-match-box-builder'
				) }
			>
				<h3>
					{ __(
						'Summary',
						'productboxes-mix-and-match-box-builder'
					) }
				</h3>
				<dl className="mmbb-flow__facts">
					{ config.type === 'fixed' ? (
						<div>
							<dt>
								{ __(
									'Box size',
									'productboxes-mix-and-match-box-builder'
								) }
							</dt>
							<dd>
								{ sprintf(
									/* translators: %d: Number of items the box holds. */
									_n(
										'%d item',
										'%d items',
										capacity,
										'productboxes-mix-and-match-box-builder'
									),
									capacity
								) }
								{ showSizes
									? edit(
											'size',
											__(
												'box size',
												'productboxes-mix-and-match-box-builder'
											)
									  )
									: null }
							</dd>
						</div>
					) : null }
					{ hasNote ? (
						<div>
							<dt>
								{ __(
									'Gift note',
									'productboxes-mix-and-match-box-builder'
								) }
							</dt>
							<dd>
								{ noteText
									? null
									: __(
											'None',
											'productboxes-mix-and-match-box-builder'
									  ) }
								{ edit(
									'note',
									__(
										'gift note',
										'productboxes-mix-and-match-box-builder'
									)
								) }
							</dd>
						</div>
					) : null }
					{ gift.to ? (
						<div>
							<dt>
								{ __(
									'To',
									'productboxes-mix-and-match-box-builder'
								) }
							</dt>
							<dd>{ gift.to }</dd>
						</div>
					) : null }
					{ gift.from ? (
						<div>
							<dt>
								{ __(
									'From',
									'productboxes-mix-and-match-box-builder'
								) }
							</dt>
							<dd>{ gift.from }</dd>
						</div>
					) : null }
					{ gift.message ? (
						<div className="is-message">
							<dt>
								{ __(
									'Message',
									'productboxes-mix-and-match-box-builder'
								) }
							</dt>
							<dd>{ gift.message }</dd>
						</div>
					) : null }
					{ gift.hide_prices ? (
						<div>
							<dt>
								{ __(
									'Packing slip',
									'productboxes-mix-and-match-box-builder'
								) }
							</dt>
							<dd>
								{ __(
									'Prices hidden',
									'productboxes-mix-and-match-box-builder'
								) }
							</dd>
						</div>
					) : null }
					{ gift.enabled && result.valid ? (
						<div>
							<dt>
								{ __(
									'Gift wrap',
									'productboxes-mix-and-match-box-builder'
								) }
							</dt>
							<dd>
								{ result.fee > 0
									? formatMoney( result.fee )
									: __(
											'Included',
											'productboxes-mix-and-match-box-builder'
									  ) }
							</dd>
						</div>
					) : null }
				</dl>
				<div className="mmbb-flow__total">
					<span>
						{ __(
							'Total',
							'productboxes-mix-and-match-box-builder'
						) }
					</span>
					<PricePair
						total={ total }
						compareAt={ compareAt }
						size="lg"
					/>
				</div>
				{ error ? (
					<div role="alert">
						<Notice tone="critical">{ error }</Notice>
					</div>
				) : null }
				<Button
					variant="max"
					size="lg"
					fullWidth
					disabled={ ! ready }
					// The preview shows the button as shoppers see it, in the box's colours; the click does nothing there.
					loading={ busy }
					onClick={ onSubmit }
					iconRight="arrowRight"
				>
					{ submitLabel }
				</Button>
				{ preview ? (
					<p className="mmbb-panel__foot">
						{ __(
							'Add to cart is turned off in the editor.',
							'productboxes-mix-and-match-box-builder'
						) }
					</p>
				) : null }
			</aside>
		</div>
	);

	const fillStep = (
		<>
			<div
				className={ `mmbb-builder__layout${
					showPanel && ! narrow ? ' has-panel' : ''
				}` }
			>
				<div className="mmbb-builder__main">
					<div role="status">{ overNotice }</div>
					{ browse }
				</div>
				{ showPanel ? (
					<div className="mmbb-builder__aside">{ panel }</div>
				) : null }
			</div>
			{ showBar ? (
				<div className="mmbb-builder__bar">
					<BoxSummaryBar
						size={ capacity }
						minItems={ minItems }
						items={ boxItems }
						tiers={ tiers }
						total={ total }
						compareAt={ compareAt }
						ctaLabel={ continueLabel }
						ctaDisabled={ ! ready }
						onOpen={ () => setDrawerOpen( true ) }
						onCheckout={ next }
						compactProgress={ template !== 'night' }
					/>
				</div>
			) : null }
			{ drawerOpen && showBar ? (
				<Drawer
					label={ payload.title }
					onClose={ () => setDrawerOpen( false ) }
				>
					{ panel }
				</Drawer>
			) : null }
		</>
	);

	// The size step: the cards, then on.
	const sizeStep = (
		<div className="mmbb-builder__section">
			{ sizeControl }
			<div className="mmbb-flow__actions">
				<Button variant="max" iconRight="arrowRight" onClick={ next }>
					{ nextAfter( 'size' ) }
				</Button>
			</div>
		</div>
	);

	const body = {
		size: sizeStep,
		fill: fillStep,
		note: noteStep,
		review: reviewStep,
	};

	return (
		<div ref={ rootRef } className="mmbb-flow">
			<Steps
				compact={ narrow }
				current={ index }
				steps={ ids.map( ( id ) => labels[ id ] ) }
				onStep={ ( at ) => goTo( ids[ at ] ) }
				canStep={ ( at ) =>
					at !== index &&
					at <= furthest &&
					( at <= fillIndex || ready )
				}
			/>
			<div className="mmbb-flow__head">
				<p className="mmbb-builder__step">
					{ sprintf(
						/* translators: 1: Number of the current step, 2: Number of steps. */
						__(
							'Step %1$d of %2$d',
							'productboxes-mix-and-match-box-builder'
						),
						index + 1,
						ids.length
					) }
				</p>
				<h3
					ref={ headingRef }
					className="mmbb-builder__subhead mmbb-flow__heading"
					tabIndex={ -1 }
				>
					{ headings[ ids[ index ] ] }
				</h3>
			</div>
			{ body[ ids[ index ] ] }
		</div>
	);
}
