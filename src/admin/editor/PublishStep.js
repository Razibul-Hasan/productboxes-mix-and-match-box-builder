import {
	Button,
	Icon,
	RadioControl,
	SearchControl,
	SelectControl,
	TextControl,
	ToggleControl,
} from '@wordpress/components';
import { useMemo, useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { caution, chevronRight } from '@wordpress/icons';
import { cleanForSlug } from '@wordpress/url';
import { getPages } from '../api';
import { useSnackbar } from '../components';
import { copyText } from '../copy-text';
import { useAdmin } from '../context';
import { useRequest } from '../hooks';
import { TEMPLATES } from './design-defaults';
import { flowFor } from './flow';
import ProductIdPicker from './ProductIdPicker';
import { curatedOf, fbtOf, quizOf, stepForPath, validateStep } from './state';
import { localInputToUtc, utcToLocalInput } from './time';
import {
	HStack,
	Text,
	ToggleGroupControl,
	ToggleGroupControlOption,
	VStack,
} from '../components/wp';

const PLACEMENTS = [
	{
		id: 'existing_page',
		title: __(
			'Add to a page I have',
			'productboxes-mix-and-match-box-builder'
		),
		description: __(
			'It goes at the top of the page.',
			'productboxes-mix-and-match-box-builder'
		),
	},
	{
		id: 'new_page',
		title: __(
			'Create a new page',
			'productboxes-mix-and-match-box-builder'
		),
		description: __(
			'We make the page and add the box.',
			'productboxes-mix-and-match-box-builder'
		),
	},
	{
		id: 'none',
		title: __(
			'I’ll place it myself',
			'productboxes-mix-and-match-box-builder'
		),
		description: __(
			'Use the ProductBoxes Box Builder block or a shortcode.',
			'productboxes-mix-and-match-box-builder'
		),
	},
];

function sizeBadge( config ) {
	if ( config.type === 'quiz' ) {
		return sprintf(
			/* translators: %d: Number of products in a quiz result. */
			_n(
				'%d product in the result',
				'%d products in the result',
				quizOf( config ).size,
				'productboxes-mix-and-match-box-builder'
			),
			quizOf( config ).size
		);
	}
	if ( config.type === 'fbt' ) {
		return sprintf(
			/* translators: %d: Most items a shopper can buy together, with the product on the page. */
			__( 'Up to %d items', 'productboxes-mix-and-match-box-builder' ),
			1 + ( Number( fbtOf( config ).max ) || 0 )
		);
	}
	if ( config.type === 'curated' ) {
		return __( 'Full set', 'productboxes-mix-and-match-box-builder' );
	}
	if ( config.type === 'bundle' ) {
		return sprintf(
			/* translators: %d: Number of items. */
			_n(
				'%d item',
				'%d items',
				config.bundle.qty,
				'productboxes-mix-and-match-box-builder'
			),
			config.bundle.qty
		);
	}
	// A fixed box is as big as its largest size. A tiered box holds up to its capacity,
	// which can be more than the top tier: shoppers keep adding after the last discount.
	const sizes =
		config.type === 'fixed'
			? config.sizes.map( ( row ) => Number( row.qty ) )
			: [];
	const maximum = sizes.length
		? Math.max( ...sizes )
		: Number( config.box.capacity );
	return sprintf(
		/* translators: %d: Maximum number of items in a box. */
		__( 'Up to %d items', 'productboxes-mix-and-match-box-builder' ),
		maximum
	);
}

function discountBadge( config ) {
	if ( config.type === 'quiz' ) {
		const { discount_type: kind, value } = quizOf( config );
		return kind === 'percent'
			? sprintf(
					/* translators: %s: Discount percentage. */
					__( '%s%% off', 'productboxes-mix-and-match-box-builder' ),
					String( value )
			  )
			: __( 'Amount off', 'productboxes-mix-and-match-box-builder' );
	}
	if ( config.type === 'curated' ) {
		const { discount_type: kind, value } = curatedOf( config );
		if ( kind === 'percent' ) {
			return sprintf(
				/* translators: %s: Discount percentage. */
				__( '%s%% off', 'productboxes-mix-and-match-box-builder' ),
				String( value )
			);
		}
		return kind === 'box_price'
			? __( 'Set price', 'productboxes-mix-and-match-box-builder' )
			: __( 'Amount off', 'productboxes-mix-and-match-box-builder' );
	}
	if ( config.type === 'bundle' ) {
		return __( 'Bundle price', 'productboxes-mix-and-match-box-builder' );
	}
	const rows = config.type === 'fixed' ? config.sizes : config.tiers;
	const percentages = rows
		.filter( ( row ) => row.discount_type === 'percent' )
		.map( ( row ) => Number( row.value ) );
	if ( percentages.length === rows.length && percentages.length ) {
		return sprintf(
			/* translators: %s: Discount percentage or slash-separated percentages. */
			__( '%s%% off', 'productboxes-mix-and-match-box-builder' ),
			percentages.join( ' / ' )
		);
	}
	return sprintf(
		/* translators: %d: Number of discount tiers or box sizes. */
		_n(
			'%d discount',
			'%d discounts',
			rows.length,
			'productboxes-mix-and-match-box-builder'
		),
		rows.length
	);
}

// The step names the editor's top bar shows for this type, so "Fix it" points at a name the owner can see.
const STEP_NAMES = ( type ) => {
	const flow = flowFor( type );
	return {
		products: flow.steps.products.nav,
		discounts: flow.steps.discounts.nav,
		design: flow.steps.design.nav,
		publish: flow.publish.nav,
	};
};

// Where a product page block shows: the pages it is picked for, and which side of Add to cart.
function FbtPlacement( { draft, error, dispatch } ) {
	const fbt = fbtOf( draft.config );
	const set = ( path, value ) => dispatch( { type: 'set', path, value } );

	return (
		<VStack spacing={ 4 }>
			<Text weight={ 600 }>
				{ __(
					'Show on these product pages',
					'productboxes-mix-and-match-box-builder'
				) }
			</Text>
			<ProductIdPicker
				label={ __(
					'Search product pages',
					'productboxes-mix-and-match-box-builder'
				) }
				ids={ fbt.anchors }
				onChange={ ( ids ) => set( 'fbt.anchors', ids ) }
				error={ error }
				simpleOnly
			/>
			<SelectControl
				label={ __(
					'Position',
					'productboxes-mix-and-match-box-builder'
				) }
				value={ fbt.position }
				options={ [
					{
						value: 'after',
						label: __(
							'After Add to cart',
							'productboxes-mix-and-match-box-builder'
						),
					},
					{
						value: 'before',
						label: __(
							'Before Add to cart',
							'productboxes-mix-and-match-box-builder'
						),
					},
				] }
				onChange={ ( value ) => set( 'fbt.position', value ) }
				__next40pxDefaultSize
				__nextHasNoMarginBottom
			/>
			<Text variant="muted">
				{ __(
					'Nothing changes on other product pages. Your theme’s normal Add to cart button stays as it is.',
					'productboxes-mix-and-match-box-builder'
				) }
			</Text>
		</VStack>
	);
}

export default function PublishStep( {
	draft,
	campaign,
	page,
	problems,
	serverErrors,
	busy,
	dispatch,
	onPublish,
	onCancel,
	onOpenStep,
} ) {
	const { timezone } = useAdmin();
	const snackbar = useSnackbar();
	const { config } = draft;
	const isFbt = config.type === 'fbt';
	const anchorError = isFbt
		? validateStep( 'publish', draft )[ 'fbt.anchors' ]
		: '';
	// Start where this box already lives; a box with no page yet gets a new one, ready to go.
	const [ placement, setPlacement ] = useState( () => {
		if ( page.pageId > 0 ) {
			return 'existing_page';
		}
		return campaign.placement?.method === 'shortcode' ? 'none' : 'new_page';
	} );
	const [ pageSearch, setPageSearch ] = useState( '' );
	const [ pageTitle, setPageTitle ] = useState( draft.title );
	const [ timing, setTiming ] = useState(
		config.schedule.start || config.schedule.end ? 'dates' : 'now'
	);
	const pages = useRequest(
		() =>
			isFbt
				? Promise.resolve( [] )
				: getPages( { search: pageSearch, per_page: 100 } ),
		[ pageSearch ]
	);
	const shortcode = campaign.placement.shortcode;
	const serverList = serverErrors || [];
	const issues = [
		...Object.keys( problems ).flatMap( ( step ) =>
			Object.entries( problems[ step ] ).map( ( [ path, message ] ) => ( {
				key: step + path,
				step,
				path,
				message,
			} ) )
		),
		...serverList.map( ( error ) => ( {
			key: 'server' + error.path + error.code,
			step: stepForPath( error.path ),
			path: error.path,
			message: error.message,
		} ) ),
	];
	let productCount =
		config.products.source === 'manual'
			? config.products.ids.length
			: config.products.term_ids.length;
	if ( isFbt ) {
		productCount = fbtOf( config ).anchors.length;
	}
	if ( config.type === 'quiz' ) {
		productCount = quizOf( config ).questions.length;
	}
	let countText;
	if ( config.type === 'quiz' ) {
		countText = sprintf(
			/* translators: %d: Number of questions in a quiz. */
			_n(
				'%d question',
				'%d questions',
				productCount,
				'productboxes-mix-and-match-box-builder'
			),
			productCount
		);
	} else if ( isFbt ) {
		countText = sprintf(
			/* translators: %d: Number of product pages. */
			_n(
				'%d product page',
				'%d product pages',
				productCount,
				'productboxes-mix-and-match-box-builder'
			),
			productCount
		);
	} else if ( config.products.source === 'category' ) {
		countText = sprintf(
			/* translators: %d: Number of product categories. */
			_n(
				'%d category',
				'%d categories',
				productCount,
				'productboxes-mix-and-match-box-builder'
			),
			productCount
		);
	} else if ( config.products.source === 'tag' ) {
		countText = sprintf(
			/* translators: %d: Number of product tags. */
			_n(
				'%d tag',
				'%d tags',
				productCount,
				'productboxes-mix-and-match-box-builder'
			),
			productCount
		);
	} else {
		countText = sprintf(
			/* translators: %d: Number of products. */
			_n(
				'%d product',
				'%d products',
				productCount,
				'productboxes-mix-and-match-box-builder'
			),
			productCount
		);
	}
	const template =
		TEMPLATES.find( ( item ) => item.id === config.design.template ) ||
		TEMPLATES[ 0 ];
	const slug = cleanForSlug( pageTitle ) || 'build-a-box';
	const placementReady =
		placement === 'none' ||
		( placement === 'existing_page' && page.pageId > 0 ) ||
		( placement === 'new_page' && pageTitle.trim() !== '' );
	// A product page block makes no page: it needs the product pages it shows on.
	const fixFirst = Object.keys( problems ).length > 0;
	const ready = ! fixFirst && ( isFbt ? ! anchorError : placementReady );
	// Says why Publish is greyed out; a product page block shows its own message by the field.
	let waitingFor = '';
	if ( fixFirst ) {
		waitingFor = __(
			'Fix the things above to publish.',
			'productboxes-mix-and-match-box-builder'
		);
	} else if (
		! isFbt &&
		placement === 'existing_page' &&
		! ( page.pageId > 0 )
	) {
		waitingFor = __(
			'Choose a page to publish.',
			'productboxes-mix-and-match-box-builder'
		);
	} else if ( ! isFbt && placement === 'new_page' && ! pageTitle.trim() ) {
		waitingFor = __(
			'Give the new page a title to publish.',
			'productboxes-mix-and-match-box-builder'
		);
	}

	const pageOptions = useMemo(
		() => [
			{
				value: '',
				label: __(
					'Choose a page',
					'productboxes-mix-and-match-box-builder'
				),
			},
			...( pages.data || [] ).map( ( item ) => ( {
				value: String( item.id ),
				label: item.title,
			} ) ),
		],
		[ pages.data ]
	);

	const set = ( path, value ) => dispatch( { type: 'set', path, value } );
	const chooseTiming = ( value ) => {
		setTiming( value );
		if ( value === 'now' ) {
			set( 'schedule', { ...config.schedule, start: null, end: null } );
		} else {
			set( 'schedule.countdown_end', null );
		}
	};
	const copyShortcode = () =>
		copyText( shortcode ).then( ( copied ) =>
			snackbar(
				copied
					? __(
							'Shortcode copied',
							'productboxes-mix-and-match-box-builder'
					  )
					: __(
							'Copy didn’t work. Select it and copy by hand.',
							'productboxes-mix-and-match-box-builder'
					  )
			)
		);
	const publish = () =>
		onPublish(
			isFbt
				? {
						placement: 'none',
						page_id: 0,
						page_title: '',
						page_slug: '',
				  }
				: {
						placement,
						page_id:
							placement === 'existing_page' ? page.pageId : 0,
						page_title:
							placement === 'new_page' ? pageTitle.trim() : '',
						page_slug: placement === 'new_page' ? slug : '',
				  }
		);

	return (
		<VStack spacing={ 0 }>
			<VStack spacing={ 6 } className="mmbb-publish__body">
				<Text variant="muted">
					{ [
						sizeBadge( config ),
						discountBadge( config ),
						countText,
						sprintf(
							/* translators: %s: Storefront template name. */
							__(
								'%s template',
								'productboxes-mix-and-match-box-builder'
							),
							template.name
						),
					].join( ' · ' ) }
				</Text>

				{ issues.length ? (
					<div className="mmbb-publish__problems" role="alert">
						<p className="mmbb-publish__problems-title">
							<Icon icon={ caution } size={ 20 } />
							{ sprintf(
								/* translators: %d: Number of problems. */
								_n(
									'Fix %d thing before publishing',
									'Fix %d things before publishing',
									issues.length,
									'productboxes-mix-and-match-box-builder'
								),
								issues.length
							) }
						</p>
						<ul className="mmbb-publish__problems-list">
							{ issues.map( ( issue ) => (
								<li key={ issue.key }>
									<button
										type="button"
										className="mmbb-publish__problem"
										onClick={ () =>
											onOpenStep( issue.step, issue.path )
										}
									>
										<span className="mmbb-publish__problem-text">
											<span className="mmbb-publish__problem-step">
												{ STEP_NAMES( config.type )[
													issue.step
												] || issue.step }
											</span>
											<span className="mmbb-publish__problem-message">
												{ issue.message }
											</span>
										</span>
										<span className="mmbb-publish__problem-go">
											{ __(
												'Fix it',
												'productboxes-mix-and-match-box-builder'
											) }
											<Icon
												icon={ chevronRight }
												size={ 20 }
											/>
										</span>
									</button>
								</li>
							) ) }
						</ul>
					</div>
				) : null }

				{ isFbt ? (
					<FbtPlacement
						draft={ draft }
						error={ anchorError }
						dispatch={ dispatch }
					/>
				) : (
					<>
						<RadioControl
							label={ __(
								'Where should shoppers find it?',
								'productboxes-mix-and-match-box-builder'
							) }
							selected={ placement }
							onChange={ setPlacement }
							options={ PLACEMENTS.map( ( item ) => ( {
								value: item.id,
								label: item.title,
								description: item.description,
							} ) ) }
						/>

						{ placement === 'existing_page' ? (
							<VStack spacing={ 3 }>
								<SearchControl
									label={ __(
										'Search pages',
										'productboxes-mix-and-match-box-builder'
									) }
									value={ pageSearch }
									onChange={ setPageSearch }
									__nextHasNoMarginBottom
								/>
								<SelectControl
									label={ __(
										'Page',
										'productboxes-mix-and-match-box-builder'
									) }
									hideLabelFromVision
									value={ String( page.pageId || '' ) }
									options={ pageOptions }
									onChange={ ( value ) =>
										page.setPageId( Number( value ) || 0 )
									}
									__next40pxDefaultSize
									__nextHasNoMarginBottom
								/>
							</VStack>
						) : null }
						{ placement === 'new_page' ? (
							<TextControl
								label={ __(
									'Page title',
									'productboxes-mix-and-match-box-builder'
								) }
								value={ pageTitle }
								onChange={ setPageTitle }
								help={ sprintf(
									/* translators: %s: Preview of a page path. */
									__(
										'Address: /%s/',
										'productboxes-mix-and-match-box-builder'
									),
									slug
								) }
								__next40pxDefaultSize
								__nextHasNoMarginBottom
							/>
						) : null }
						{ placement === 'none' ? (
							<VStack spacing={ 3 }>
								<Text>
									<code>{ shortcode }</code>
								</Text>
								<Text variant="muted">
									{ __(
										'Or add the ProductBoxes Box Builder block.',
										'productboxes-mix-and-match-box-builder'
									) }
								</Text>
								<div>
									<Button
										variant="secondary"
										onClick={ copyShortcode }
										__next40pxDefaultSize
									>
										{ __(
											'Copy shortcode',
											'productboxes-mix-and-match-box-builder'
										) }
									</Button>
								</div>
							</VStack>
						) : null }
					</>
				) }

				<ToggleGroupControl
					label={ __(
						'When',
						'productboxes-mix-and-match-box-builder'
					) }
					value={ timing }
					onChange={ chooseTiming }
					isBlock
					__nextHasNoMarginBottom
					__next40pxDefaultSize
				>
					<ToggleGroupControlOption
						value="now"
						label={ __(
							'Right away',
							'productboxes-mix-and-match-box-builder'
						) }
					/>
					<ToggleGroupControlOption
						value="dates"
						label={ __(
							'Pick dates',
							'productboxes-mix-and-match-box-builder'
						) }
					/>
				</ToggleGroupControl>
				{ timing === 'dates' ? (
					<VStack spacing={ 4 }>
						<TextControl
							type="datetime-local"
							label={ __(
								'Starts',
								'productboxes-mix-and-match-box-builder'
							) }
							value={ utcToLocalInput(
								config.schedule.start,
								timezone
							) }
							onChange={ ( value ) =>
								set(
									'schedule.start',
									localInputToUtc( value, timezone )
								)
							}
							__next40pxDefaultSize
							__nextHasNoMarginBottom
						/>
						<TextControl
							type="datetime-local"
							label={ __(
								'Ends',
								'productboxes-mix-and-match-box-builder'
							) }
							value={ utcToLocalInput(
								config.schedule.end,
								timezone
							) }
							help={ sprintf(
								/* translators: %s: Store time zone name or UTC offset. */
								__(
									'Times use the store time zone: %s.',
									'productboxes-mix-and-match-box-builder'
								),
								timezone
							) }
							onChange={ ( value ) =>
								set(
									'schedule.end',
									localInputToUtc( value, timezone )
								)
							}
							__next40pxDefaultSize
							__nextHasNoMarginBottom
						/>
					</VStack>
				) : null }
				{ isFbt ? null : (
					<VStack spacing={ 4 }>
						<ToggleControl
							label={
								timing === 'dates'
									? __(
											'Show a countdown in the last 3 days',
											'productboxes-mix-and-match-box-builder'
									  )
									: __(
											'Show a countdown',
											'productboxes-mix-and-match-box-builder'
									  )
							}
							checked={ config.schedule.countdown_days > 0 }
							onChange={ ( enabled ) =>
								set(
									'schedule.countdown_days',
									enabled ? 3 : 0
								)
							}
							__nextHasNoMarginBottom
						/>
						{ timing === 'now' &&
						config.schedule.countdown_days > 0 ? (
							<TextControl
								type="datetime-local"
								label={ __(
									'Count down to',
									'productboxes-mix-and-match-box-builder'
								) }
								value={ utcToLocalInput(
									config.schedule.countdown_end,
									timezone
								) }
								help={
									problems.discounts?.[
										'schedule.countdown_end'
									] ||
									__(
										'The box stays on after this. Only the timer stops.',
										'productboxes-mix-and-match-box-builder'
									)
								}
								onChange={ ( value ) =>
									set(
										'schedule.countdown_end',
										localInputToUtc( value, timezone )
									)
								}
								__next40pxDefaultSize
								__nextHasNoMarginBottom
							/>
						) : null }
					</VStack>
				) }
			</VStack>

			<HStack
				className="mmbb-publish__footer"
				justify="flex-end"
				spacing={ 2 }
			>
				{ waitingFor && ! busy ? (
					<Text variant="muted" className="mmbb-publish__hint">
						{ waitingFor }
					</Text>
				) : null }
				<Button
					variant="tertiary"
					onClick={ onCancel }
					__next40pxDefaultSize
				>
					{ __( 'Cancel', 'productboxes-mix-and-match-box-builder' ) }
				</Button>
				<Button
					variant="primary"
					isBusy={ busy }
					disabled={ busy || ! ready }
					onClick={ publish }
					__next40pxDefaultSize
				>
					{ ! isFbt && placement === 'new_page'
						? __(
								'Create page and publish',
								'productboxes-mix-and-match-box-builder'
						  )
						: __(
								'Publish',
								'productboxes-mix-and-match-box-builder'
						  ) }
				</Button>
			</HStack>
		</VStack>
	);
}
