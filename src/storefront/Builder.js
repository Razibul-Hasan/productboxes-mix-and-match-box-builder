import {
	useEffect,
	useLayoutEffect,
	useMemo,
	useReducer,
	useRef,
	useState,
} from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import {
	BoxPanel,
	BoxSizePicker,
	BoxSummaryBar,
	Checkbox,
	Chips,
	MoneyProvider,
	Notice,
	ProductTile,
	SelectField,
	Steps,
	TextField,
	Toast,
	useMoney,
} from '../components';
import { toMinor } from '../shared/pricing';
import { sizeTag, tierLabel, tierList } from '../shared/tiers';
import { addBoxToCart } from './api';
import CuratedSet from './CuratedSet';
import Drawer from './Drawer';
import FbtBlock from './FbtBlock';
import FreeGift from './FreeGift';
import Hero from './Hero';
import { NARROW_BELOW, useContainerWidth } from './hooks';
import QuizFlow from './QuizFlow';
import {
	capacityFor,
	cartRows,
	countOf,
	createEnv,
	emptyState,
	expand,
	limitFor,
	overBy,
	priceBox,
	reducer,
	restore,
	tierReached,
} from './state';
import StepFlow from './StepFlow';
import { loadBox, saveBox } from './storage';
import { track, analyticsSession } from './track';
import TemplateRenderer from './templates/TemplateRenderer';

const TOAST_MS = 2600;

function sortProducts( products, order ) {
	const list = products.slice();
	if ( order === 'price_asc' ) {
		return list.sort( ( a, b ) => a.price - b.price );
	}
	if ( order === 'price_desc' ) {
		return list.sort( ( a, b ) => b.price - a.price );
	}
	if ( order === 'name' ) {
		return list.sort( ( a, b ) => a.name.localeCompare( b.name ) );
	}
	return list;
}

function startState( env, payload, preview ) {
	if ( payload.edit ) {
		return restore( env, {
			items: expand( payload.edit.items ),
			size: payload.edit.size,
			gift: payload.edit.gift,
		} );
	}
	if ( preview ) {
		return emptyState( env );
	}
	return restore( env, loadBox( payload.id ) );
}

function BuilderView( { payload, preview, navigate, quizResult } ) {
	const formatMoney = useMoney();
	const { config, settings, view } = payload;
	const decimals = Number.isInteger( payload.money.decimals )
		? payload.money.decimals
		: 2;
	const convert = ( amount ) => toMinor( amount, decimals );

	const env = useMemo( () => createEnv( payload ), [ payload ] );
	const [ state, dispatch ] = useReducer(
		( current, action ) => reducer( current, action, env ),
		null,
		() => startState( env, payload, preview )
	);

	const rootRef = useRef( null );
	const width = useContainerWidth( rootRef );
	const template = config.design.template || 'spotlight';
	// Compact measures its padded card content, so its desktop reference is
	// 496px wide inside a 560px shell. Keep that layout until genuinely narrow.
	// Add-ons have one small layout for every width, so the phone layout never applies.
	const narrow =
		config.type !== 'fbt' &&
		width < ( template === 'compact' ? 480 : NARROW_BELOW );

	useLayoutEffect( () => {
		const root = rootRef.current?.closest( '.mmbb-builder' );
		if ( ! root ) {
			return undefined;
		}
		root.classList.toggle( 'is-mmbb-narrow', narrow );
		return () => root.classList.remove( 'is-mmbb-narrow' );
	}, [ narrow ] );

	const [ category, setCategory ] = useState( 'all' );
	const [ order, setOrder ] = useState( 'default' );
	const [ drawerOpen, setDrawerOpen ] = useState( false );
	const [ busy, setBusy ] = useState( false );
	const [ error, setError ] = useState( '' );
	const [ toast, setToast ] = useState( '' );

	// The server's clock, so a countdown is right on a cached page and a wrong device clock.
	const offset = useMemo(
		() => ( Date.parse( payload.now ) || Date.now() ) - Date.now(),
		[ payload.now ]
	);
	const nowMs = Date.now() + offset;

	const curated = config.type === 'curated';
	// Frequently bought together sits under Add to cart on a product page: its own compact view.
	const fbt = config.type === 'fbt';
	// The preference quiz: questions, then a set picked from the answers.
	const quizType = config.type === 'quiz';
	// The step by step flow. A curated set is one list, so it keeps its own view.
	const stepsFlow =
		config.design.flow === 'steps' && ! curated && ! fbt && ! quizType;
	const capacity = capacityFor( config, state.size );
	const count = state.items.length;
	const full = capacity > 0 && count >= capacity;
	// Picks beyond a smaller size the shopper switched to. The box can't go to the cart until 0.
	const over = overBy( env, state );
	const result = priceBox( env, state, decimals );

	// Keep the box in progress, so a reload keeps the picks.
	useEffect( () => {
		if ( ! preview && ! busy ) {
			saveBox( payload.id, state );
		}
	}, [ state, preview, busy, payload.id ] );

	useEffect( () => {
		track( 'view', { campaignId: payload.id, tracking: payload.tracking } );
	}, [ payload.id, payload.tracking ] );

	// One toast for each newly unlocked tier. Restoring a box does not count.
	const reached = tierReached( config, count );
	const lastTier = useRef( reached );
	useEffect( () => {
		if ( reached > lastTier.current ) {
			track( 'tier_reached', {
				campaignId: payload.id,
				qty: reached,
				tracking: payload.tracking,
			} );
			const tier = config.tiers.find( ( row ) => row.qty === reached );
			if ( settings.unlockToast && tier && ! preview ) {
				setToast(
					sprintf(
						/* translators: %s: Discount label, for example "15% off". */
						__(
							'You unlocked %s',
							'productboxes-mix-and-match-box-builder'
						),
						tierLabel( tier, formatMoney, convert )
					)
				);
			}
		}
		lastTier.current = reached;
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ reached ] );
	useEffect( () => {
		if ( ! toast ) {
			return undefined;
		}
		const timer = setTimeout( () => setToast( '' ), TOAST_MS );
		return () => clearTimeout( timer );
	}, [ toast ] );

	// A drawer has nothing to show on a wide screen.
	useEffect( () => {
		if ( ! narrow ) {
			setDrawerOpen( false );
		}
	}, [ narrow ] );

	const categories = useMemo( () => {
		const found = new Map();
		Object.values( env.products ).forEach( ( product ) => {
			if ( env.hideSoldOut && product.stock === 0 ) {
				return;
			}
			product.categories.forEach( ( term ) => {
				const entry = found.get( term.id ) || {
					value: term.id,
					label: term.name,
					count: 0,
				};
				entry.count++;
				found.set( term.id, entry );
			} );
		} );
		return Array.from( found.values() );
	}, [ env ] );

	const visible = useMemo( () => {
		const list = ( payload.products || [] ).filter(
			( product ) =>
				! ( env.hideSoldOut && product.stock === 0 ) &&
				( category === 'all' ||
					product.categories.some(
						( term ) => term.id === category
					) )
		);
		return sortProducts( list, order );
	}, [ payload.products, env, category, order ] );

	const tiers =
		config.type === 'tiered'
			? tierList( config.tiers, formatMoney, convert )
			: [];
	const minItems =
		config.type === 'tiered'
			? Math.min( Number( config.box.min_items ) || 1, capacity )
			: capacity;

	const boxItems = state.items.map( ( id ) => {
		const product = env.products[ id ];
		return {
			id,
			name: product.name,
			image: product.image || undefined,
			price: product.price,
		};
	} );

	const subtotal = result.valid
		? result.subtotal + result.fee
		: result.subtotal;
	const total = result.valid ? result.total : result.subtotal;
	const editing = Boolean( payload.edit );
	const overLabel = sprintf(
		/* translators: %d: Number of items to take out of the box. */
		_n(
			'Remove %d item to continue',
			'Remove %d items to continue',
			over,
			'productboxes-mix-and-match-box-builder'
		),
		over
	);
	let ctaLabel =
		settings.ctaLabel ||
		( editing
			? __( 'Update your box', 'productboxes-mix-and-match-box-builder' )
			: undefined );
	if ( over > 0 ) {
		ctaLabel = overLabel;
	}

	const forcePanel = [ 'pastel', 'editorial', 'split' ].includes( template );
	const forceBar = [ 'night', 'compact' ].includes( template );
	const showPanel =
		! narrow && ! forceBar && ( forcePanel || view.layout !== 'bar' );
	const showBar = narrow || forceBar || ! showPanel;
	const columns = Math.max(
		2,
		narrow ? 2 : view.columns - ( showPanel && width < 1100 ? 1 : 0 )
	);

	function toggleRow( row, on ) {
		dispatch( { type: 'toggleRow', productId: row.productId, on } );
		if ( on ) {
			track( 'add_item', {
				tracking: payload.tracking,
				campaignId: payload.id,
				productId: state.choice[ row.productId ],
			} );
		}
	}

	function pickOption( row, id ) {
		dispatch( { type: 'pickOption', productId: row.productId, id } );
	}

	// Sends the rows to the cart. Returns true when the shopper is on their way to it.
	async function addToCart( { rows, size = 0, anchor, quiz } ) {
		setBusy( true );
		setError( '' );
		const outcome = await addBoxToCart( {
			cart: payload.cart,
			campaignId: payload.id,
			analyticsSession: payload.tracking ? analyticsSession() : '',
			rows,
			size,
			gift: state.gift,
			editKey: payload.edit ? payload.edit.key : '',
			...( anchor ? { anchor } : {} ),
			...( quiz ? { quiz } : {} ),
		} );
		if ( outcome.ok ) {
			saveBox( payload.id, { ...state, items: [] } );
			navigate( outcome.cartUrl );
			return true;
		}
		setError( outcome.message );
		setBusy( false );
		return false;
	}

	async function submit() {
		if ( preview || busy || count === 0 || over > 0 ) {
			return;
		}
		const sent = await addToCart( {
			rows: cartRows( env, state ),
			size: config.type === 'fixed' ? state.size : 0,
		} );
		if ( ! sent && narrow && showBar && ! stepsFlow ) {
			setDrawerOpen( true );
		}
	}

	async function submitFbt( rows, anchor ) {
		if ( preview || busy ) {
			return;
		}
		await addToCart( { rows, anchor } );
	}

	async function submitQuiz( rows, answers ) {
		if ( preview || busy || ! rows.length ) {
			return;
		}
		await addToCart( { rows, quiz: answers } );
	}

	const gift = (
		<div className="mmbb-builder__gift">
			{ payload.freeGift ? (
				<FreeGift
					gift={ payload.freeGift }
					count={ count }
					capacity={ capacity }
				/>
			) : null }
			{ config.extras.gift_wrap.enabled ? (
				<Checkbox
					label={ __(
						'Make it a gift',
						'productboxes-mix-and-match-box-builder'
					) }
					description={
						config.extras.gift_wrap.fee > 0
							? sprintf(
									/* translators: %s: Gift wrap price with currency. */
									__(
										'Ribbon, card and no prices inside. Adds %s.',
										'productboxes-mix-and-match-box-builder'
									),
									formatMoney(
										convert( config.extras.gift_wrap.fee )
									)
							  )
							: __(
									'Ribbon, card and no prices inside.',
									'productboxes-mix-and-match-box-builder'
							  )
					}
					checked={ state.gift.enabled }
					onChange={ ( enabled ) =>
						dispatch( { type: 'gift', gift: { enabled } } )
					}
				/>
			) : null }
			{ config.extras.gift_message ? (
				<TextField
					label={ __(
						'Gift message',
						'productboxes-mix-and-match-box-builder'
					) }
					multiline
					rows={ 2 }
					maxLength={ 200 }
					placeholder={ __(
						'Write a short note (optional)',
						'productboxes-mix-and-match-box-builder'
					) }
					value={ state.gift.message }
					onChange={ ( event ) =>
						dispatch( {
							type: 'gift',
							gift: { message: event.target.value },
						} )
					}
				/>
			) : null }
			{ error ? (
				<div role="alert">
					<Notice tone="critical">{ error }</Notice>
				</div>
			) : null }
		</div>
	);

	const panel = (
		<BoxPanel
			variant={ template }
			size={ capacity }
			minItems={ minItems }
			items={ boxItems }
			tiers={ tiers }
			subtotal={ subtotal }
			total={ total }
			ctaLabel={ ctaLabel }
			ctaDisabled={ over > 0 }
			ctaLoading={ busy }
			onCheckout={ submit }
			onRemove={ ( index ) => dispatch( { type: 'removeAt', index } ) }
			footnote={
				preview
					? __(
							'Add to cart is turned off in the editor.',
							'productboxes-mix-and-match-box-builder'
					  )
					: undefined
			}
		>
			{ gift }
		</BoxPanel>
	);

	const sizes = config.type === 'fixed' ? config.sizes : [];
	// A single size is already chosen, so there is nothing to pick.
	const showSizes = sizes.length > 1;
	const step = full && ! over ? 2 : 1;

	const overNotice =
		over > 0 ? (
			<Notice
				tone="warning"
				title={ sprintf(
					/* translators: 1: Number of items to take out, 2: Box size. */
					_n(
						'Remove %1$d item to fit a box of %2$d',
						'Remove %1$d items to fit a box of %2$d',
						over,
						'productboxes-mix-and-match-box-builder'
					),
					over,
					capacity
				) }
			>
				{ __(
					'Your picks are kept. Take some out, or pick a bigger box.',
					'productboxes-mix-and-match-box-builder'
				) }
			</Notice>
		) : null;

	const sizeControl = (
		<>
			<BoxSizePicker
				name={ `mmbb-size-${ payload.id }` }
				layout={ narrow ? 'pills' : 'cards' }
				value={ state.size }
				onChange={ ( size ) =>
					dispatch( {
						type: 'setSize',
						size,
					} )
				}
				sizes={ sizes.map( ( row ) => ( {
					qty: row.qty,
					tag: sizeTag( row.tag ),
					price:
						row.discount_type === 'box_price' && row.value > 0
							? convert( row.value )
							: undefined,
					save:
						row.discount_type === 'box_price'
							? undefined
							: tierLabel( row, formatMoney, convert ),
				} ) ) }
			/>
			<div role="status">{ overNotice }</div>
		</>
	);

	const browse = (
		<>
			<div className="mmbb-builder__filters">
				{ categories.length > 1 ? (
					<Chips
						label={ __(
							'Category',
							'productboxes-mix-and-match-box-builder'
						) }
						value={ category }
						onChange={ setCategory }
						options={ [
							{
								value: 'all',
								label: __(
									'All',
									'productboxes-mix-and-match-box-builder'
								),
								count: Object.keys( env.products ).length,
							},
							...categories,
						] }
					/>
				) : (
					<span />
				) }
				{ config.design.show_sort !== false && visible.length > 1 ? (
					<SelectField
						className="mmbb-builder__sort"
						aria-label={ __(
							'Sort products',
							'productboxes-mix-and-match-box-builder'
						) }
						value={ order }
						onChange={ ( event ) => setOrder( event.target.value ) }
						options={ [
							{
								value: 'default',
								label: __(
									'Featured',
									'productboxes-mix-and-match-box-builder'
								),
							},
							{
								value: 'price_asc',
								label: __(
									'Price: low to high',
									'productboxes-mix-and-match-box-builder'
								),
							},
							{
								value: 'price_desc',
								label: __(
									'Price: high to low',
									'productboxes-mix-and-match-box-builder'
								),
							},
							{
								value: 'name',
								label: __(
									'Name',
									'productboxes-mix-and-match-box-builder'
								),
							},
						] }
					/>
				) : null }
			</div>

			{ visible.length ? (
				<div className="mmbb-builder__grid">
					{ visible.map( ( product ) => {
						const qty = countOf( state.items, product.id );
						const limit = limitFor( env, product.id );
						const atLimit = qty >= limit;
						return (
							<ProductTile
								key={ product.id }
								name={ product.name }
								meta={ product.meta || undefined }
								price={ product.price }
								compareAt={
									config.design.cards?.show_compare_price
										? product.compare_at || undefined
										: undefined
								}
								image={ product.image || undefined }
								badge={
									config.design.cards?.show_sale_badge
										? product.badge || undefined
										: undefined
								}
								stock={
									product.stock === null
										? undefined
										: product.stock
								}
								qty={ qty }
								boxFull={ full || atLimit }
								limitReached={ atLimit && ! full ? limit : 0 }
								addLabel={
									config.design.content?.add_label ||
									undefined
								}
								onAdd={ () => {
									dispatch( {
										type: 'add',
										id: product.id,
									} );
									track( 'add_item', {
										tracking: payload.tracking,
										campaignId: payload.id,
										productId: product.id,
									} );
								} }
								onChange={ ( next ) => {
									dispatch( {
										type: 'setQty',
										id: product.id,
										qty: next,
									} );
									if ( next > qty && ! full && ! atLimit ) {
										track( 'add_item', {
											tracking: payload.tracking,
											campaignId: payload.id,
											productId: product.id,
										} );
									}
								} }
							/>
						);
					} ) }
				</div>
			) : (
				<p className="mmbb-builder__empty">
					{ __(
						'No products to show right now.',
						'productboxes-mix-and-match-box-builder'
					) }
				</p>
			) }
		</>
	);

	return (
		<TemplateRenderer
			template={ template }
			inline={ fbt }
			context={ {
				// The add-ons block titles itself; the box's own name is for the merchant.
				headline:
					config.design.headline || ( fbt ? '' : payload.title ),
				intro: config.design.intro || '',
				count,
				// A quiz and add-ons have no box to fill: their capacity is a hidden default, so
				// templates that show a count or "Up to" leave it out.
				capacity: quizType || fbt ? 0 : capacity,
				tiers,
			} }
		>
			<div
				ref={ rootRef }
				className={ `mmbb-builder__inner ${
					narrow ? 'is-narrow' : 'is-wide'
				} is-summary-${
					config.design.summary?.position || 'right'
				} is-progress-${
					config.design.summary?.progress || 'bar'
				} is-slots-${
					config.design.summary?.slots || 'photos'
				} is-button-${ config.design.buttons?.style || 'fill' }${
					config.design.typography?.button_uppercase
						? ' has-uppercase-buttons'
						: ''
				}` }
				style={ {
					'--mmbb-columns': columns,
					'--mmbb-capacity': Math.max( 1, capacity ),
				} }
			>
				{ view.showHero && ! fbt ? (
					<Hero
						payload={ payload }
						nowMs={ nowMs }
						decimals={ decimals }
					/>
				) : null }

				{ editing ? (
					<Notice tone="info">
						{ __(
							'You’re editing the box from your cart. Update it when you’re done.',
							'productboxes-mix-and-match-box-builder'
						) }
					</Notice>
				) : null }

				{ narrow && showSizes && ! stepsFlow ? (
					<Steps
						compact
						current={ step }
						steps={ [
							__(
								'Pick a size',
								'productboxes-mix-and-match-box-builder'
							),
							__(
								'Fill your box',
								'productboxes-mix-and-match-box-builder'
							),
							__(
								'Checkout',
								'productboxes-mix-and-match-box-builder'
							),
						] }
					/>
				) : null }

				{ curated ? (
					<CuratedSet
						env={ env }
						state={ state }
						result={ result }
						subtotal={ subtotal }
						total={ total }
						narrow={ narrow }
						busy={ busy }
						preview={ preview }
						editing={ editing }
						ctaLabel={ settings.ctaLabel }
						convert={ convert }
						onToggle={ toggleRow }
						onPick={ pickOption }
						onSubmit={ submit }
					>
						{ gift }
					</CuratedSet>
				) : null }

				{ fbt ? (
					<FbtBlock
						payload={ payload }
						env={ env }
						decimals={ decimals }
						convert={ convert }
						busy={ busy }
						preview={ preview }
						error={ error }
						onSubmit={ submitFbt }
					/>
				) : null }

				{ quizType ? (
					<QuizFlow
						payload={ payload }
						decimals={ decimals }
						convert={ convert }
						narrow={ narrow }
						busy={ busy }
						preview={ preview }
						error={ error }
						ctaLabel={ settings.ctaLabel }
						quizResult={ quizResult }
						onSubmit={ submitQuiz }
					/>
				) : null }

				{ stepsFlow ? (
					<StepFlow
						payload={ payload }
						state={ state }
						dispatch={ dispatch }
						template={ template }
						narrow={ narrow }
						showPanel={ showPanel }
						showBar={ showBar }
						capacity={ capacity }
						minItems={ minItems }
						count={ count }
						over={ over }
						result={ result }
						subtotal={ subtotal }
						total={ total }
						convert={ convert }
						boxItems={ boxItems }
						tiers={ tiers }
						editing={ editing }
						preview={ preview }
						busy={ busy }
						error={ error }
						drawerOpen={ drawerOpen }
						setDrawerOpen={ setDrawerOpen }
						showSizes={ showSizes }
						sizeControl={ sizeControl }
						overNotice={ overNotice }
						overLabel={ overLabel }
						browse={ browse }
						onSubmit={ submit }
					/>
				) : null }

				{ ! curated && ! fbt && ! quizType && ! stepsFlow ? (
					<>
						<div
							className={ `mmbb-builder__layout${
								showPanel && ! narrow ? ' has-panel' : ''
							}` }
						>
							<div className="mmbb-builder__main">
								{ showSizes ? (
									<div className="mmbb-builder__section">
										<p className="mmbb-builder__step">
											{ __(
												'Step 1',
												'productboxes-mix-and-match-box-builder'
											) }
										</p>
										<h3 className="mmbb-builder__subhead">
											{ __(
												'Pick a box size',
												'productboxes-mix-and-match-box-builder'
											) }
										</h3>
										{ sizeControl }
										<p className="mmbb-builder__step">
											{ __(
												'Step 2',
												'productboxes-mix-and-match-box-builder'
											) }
										</p>
										<h3 className="mmbb-builder__subhead">
											{ __(
												'Fill your box',
												'productboxes-mix-and-match-box-builder'
											) }
										</h3>
									</div>
								) : null }

								{ browse }
							</div>

							{ showPanel ? (
								<div className="mmbb-builder__aside">
									{ panel }
								</div>
							) : null }
						</div>

						{ showBar ? (
							<div className="mmbb-builder__bar">
								{ error && ! drawerOpen ? (
									<div role="alert">
										<Notice tone="critical">
											{ error }
										</Notice>
									</div>
								) : null }
								<BoxSummaryBar
									size={ capacity }
									minItems={ minItems }
									items={ boxItems }
									tiers={ tiers }
									total={ total }
									compareAt={
										result.discount > 0 ? subtotal : null
									}
									ctaLabel={ ctaLabel }
									ctaDisabled={ over > 0 }
									ctaLoading={ busy }
									onOpen={ () => setDrawerOpen( true ) }
									onCheckout={ submit }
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
				) : null }

				{ toast ? (
					<div className="mmbb-builder__toast">
						<Toast icon="sparkle">{ toast }</Toast>
					</div>
				) : null }
			</div>
		</TemplateRenderer>
	);
}

/**
 * The storefront builder.
 *
 * @param {Object}   props
 * @param {Object}   props.payload    Storefront payload from the page, or from `/campaigns/{id}/preview`.
 * @param {boolean}  props.preview    True in the block editor: add to cart is off and nothing is stored.
 * @param {Function} props.navigate   Called with the cart URL after a box is added.
 * @param {Function} props.quizResult Quiz only, editor preview: `( answers ) => Promise<{ products, set_size }>`, used instead of the live result endpoint.
 */
export default function Builder( {
	payload,
	preview = false,
	navigate = ( url ) => window.location.assign( url ),
	quizResult,
} ) {
	return (
		<MoneyProvider settings={ payload.money }>
			<BuilderView
				payload={ payload }
				preview={ preview }
				navigate={ navigate }
				quizResult={ quizResult }
			/>
		</MoneyProvider>
	);
}
