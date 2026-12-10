import { __, sprintf } from '@wordpress/i18n';
import {
	Button,
	Card,
	CardBody,
	Notice,
	Panel,
	PanelBody,
	RadioControl,
	RangeControl,
	SelectControl,
	TextControl,
	ToggleControl,
} from '@wordpress/components';
import { plus, trash } from '@wordpress/icons';
import { useMoney } from '../../components';
import { toMinor } from '../../shared/pricing';
import { useAdmin } from '../context';
import {
	HStack,
	InputControlPrefixWrapper,
	InputControlSuffixWrapper,
	Text,
	ToggleGroupControl,
	ToggleGroupControlOption,
	VStack,
} from '../components/wp';
import { boxTypeTitle } from '../format';
import { NumberField, tierLabel, useOpenOnError } from './fields';
import GiftProductField from './GiftProductField';
import QuizResult from './QuizResult';
import { curatedOf, FBT_TITLE_MAX, fbtOf, giftNoteOf, toNumber } from './state';

const MAX_ROWS = 6;

// What each discount type means, shown under the switch.
function discountTypeHelp( type, isSizes ) {
	if ( type === 'percent' ) {
		return __(
			'Take a percentage off the items’ total price.',
			'productboxes-mix-and-match-box-builder'
		);
	}
	if ( type === 'fixed_amount' ) {
		return __(
			'Take a set amount off the items’ total price.',
			'productboxes-mix-and-match-box-builder'
		);
	}
	return isSizes
		? __(
				'Charge one set price for each box size, whatever goes in it.',
				'productboxes-mix-and-match-box-builder'
		  )
		: __(
				'Charge one set price for the whole box, whatever goes in it.',
				'productboxes-mix-and-match-box-builder'
		  );
}

// Closed panels say what is set inside, so the owner needn't open them to check.
function boxRulesTitle( config ) {
	const { box } = config;
	if ( config.type === 'tiered' ) {
		return sprintf(
			/* translators: 1: Most items a box holds. 2: Fewest items to check out. */
			__(
				'Box rules: up to %1$d items, at least %2$d',
				'productboxes-mix-and-match-box-builder'
			),
			Number( box.capacity ) || 0,
			Number( box.min_items ) || 0
		);
	}
	if ( config.type === 'fixed' ) {
		return sprintf(
			/* translators: %d: Most items a box holds. */
			__(
				'Box rules: up to %d items',
				'productboxes-mix-and-match-box-builder'
			),
			Number( box.capacity ) || 0
		);
	}
	return __( 'Box rules', 'productboxes-mix-and-match-box-builder' );
}

function extrasTitle( extras ) {
	const on = [
		extras.gift_message
			? __( 'gift message', 'productboxes-mix-and-match-box-builder' )
			: '',
		extras.gift_wrap.enabled
			? __( 'gift wrap', 'productboxes-mix-and-match-box-builder' )
			: '',
		extras.free_gift.enabled
			? __( 'free gift', 'productboxes-mix-and-match-box-builder' )
			: '',
	].filter( Boolean );
	return on.length
		? sprintf(
				/* translators: %s: Extras that are on, such as "gift wrap, free gift". */
				__( 'Extras: %s', 'productboxes-mix-and-match-box-builder' ),
				on.join( ', ' )
		  )
		: __( 'Extras: none on', 'productboxes-mix-and-match-box-builder' );
}
function moneyPrefix( money ) {
	return money.symbol || '';
}

// The tiers or sizes list: one small card per row.
function RowsEditor( { kind, draft, errors, dispatch } ) {
	const { money } = useAdmin();
	const formatMoney = useMoney();
	const { config } = draft;
	const rows = config[ kind ];
	const isSizes = kind === 'sizes';
	const decimals = Number.isInteger( money.decimals ) ? money.decimals : 2;
	const convert = ( amount ) => toMinor( amount, decimals );
	// A product page block holds the page's product plus its suggestions.
	const isFbt = config.type === 'fbt';
	const capacity = isFbt
		? 1 + ( toNumber( fbtOf( config ).max ) || 1 )
		: toNumber( config.box.capacity ) || 1;
	const type =
		( rows[ 0 ] && rows[ 0 ].discount_type ) ||
		( isSizes ? 'box_price' : 'percent' );

	const rowsPanel = useOpenOnError( errors, [ kind + '.' ], true );
	const set = ( path, value ) => dispatch( { type: 'set', path, value } );
	const setType = ( value ) =>
		set(
			kind,
			rows.map( ( row ) => ( { ...row, discount_type: value } ) )
		);
	const add = () => {
		const last = rows[ rows.length - 1 ];
		const qty = last
			? Math.min( capacity, ( toNumber( last.qty ) || 0 ) + 2 )
			: Math.min( capacity, 4 );
		const value = last
			? ( toNumber( last.value ) || 0 ) + ( type === 'percent' ? 5 : 0 )
			: 10;
		set( kind, [
			...rows,
			{
				qty,
				discount_type: type,
				value,
				...( isSizes ? { tag: '' } : {} ),
			},
		] );
	};
	const remove = ( index ) =>
		set(
			kind,
			rows.filter( ( row, i ) => i !== index )
		);

	const typeOptions = [
		{
			value: 'percent',
			label: __( 'Percent', 'productboxes-mix-and-match-box-builder' ),
		},
		{
			value: 'fixed_amount',
			label: __(
				'Fixed amount',
				'productboxes-mix-and-match-box-builder'
			),
		},
		{
			value: 'box_price',
			label: __( 'Box price', 'productboxes-mix-and-match-box-builder' ),
		},
	];
	let quantityHeading = __(
		'When the box has',
		'productboxes-mix-and-match-box-builder'
	);
	if ( isSizes ) {
		quantityHeading = __(
			'Items',
			'productboxes-mix-and-match-box-builder'
		);
	} else if ( isFbt ) {
		quantityHeading = __(
			'When they buy',
			'productboxes-mix-and-match-box-builder'
		);
	}
	const valueHeading =
		type === 'box_price'
			? __( 'Price', 'productboxes-mix-and-match-box-builder' )
			: __( 'Discount', 'productboxes-mix-and-match-box-builder' );

	return (
		<PanelBody
			title={
				isSizes
					? __(
							'Box sizes',
							'productboxes-mix-and-match-box-builder'
					  )
					: __(
							'Discount tiers',
							'productboxes-mix-and-match-box-builder'
					  )
			}
			{ ...rowsPanel }
		>
			<VStack spacing={ 4 }>
				<Text variant="muted">
					{ isSizes
						? __(
								'Shoppers pick one size and fill every slot.',
								'productboxes-mix-and-match-box-builder'
						  )
						: null }
					{ ! isSizes && isFbt
						? __(
								'Count includes the product on the page.',
								'productboxes-mix-and-match-box-builder'
						  )
						: null }
					{ ! isSizes && ! isFbt
						? __(
								'Each tier unlocks when the box reaches its item count.',
								'productboxes-mix-and-match-box-builder'
						  )
						: null }
				</Text>
				<ToggleGroupControl
					label={ __(
						'Discount type',
						'productboxes-mix-and-match-box-builder'
					) }
					help={ discountTypeHelp( type, isSizes ) }
					isBlock
					value={ type }
					onChange={ setType }
					__nextHasNoMarginBottom
					__next40pxDefaultSize
				>
					{ typeOptions.map( ( option ) => (
						<ToggleGroupControlOption
							key={ option.value }
							value={ option.value }
							label={ option.label }
						/>
					) ) }
				</ToggleGroupControl>
				{ errors[ kind ] ? (
					<Notice status="error" isDismissible={ false }>
						{ errors[ kind ] }
					</Notice>
				) : null }
				{ rows.map( ( row, index ) => {
					const base = kind + '.' + index;
					const label = tierLabel( row, formatMoney, convert );
					return (
						<Card key={ index } size="small">
							<CardBody>
								<VStack spacing={ 3 }>
									<HStack alignment="bottom" spacing={ 2 }>
										<NumberField
											label={ quantityHeading }
											suffix={
												<InputControlSuffixWrapper>
													{ __(
														'items',
														'productboxes-mix-and-match-box-builder'
													) }
												</InputControlSuffixWrapper>
											}
											value={ row.qty }
											error={ errors[ base + '.qty' ] }
											inlineError={ false }
											min={ 1 }
											max={ capacity }
											onChange={ ( value ) =>
												set( base + '.qty', value )
											}
										/>
										<NumberField
											label={ valueHeading }
											prefix={
												type ===
												'percent' ? undefined : (
													<InputControlPrefixWrapper>
														{ moneyPrefix( money ) }
													</InputControlPrefixWrapper>
												)
											}
											suffix={
												type === 'percent' ? (
													<InputControlSuffixWrapper>
														%
													</InputControlSuffixWrapper>
												) : undefined
											}
											value={ row.value }
											error={ errors[ base + '.value' ] }
											inlineError={ false }
											onChange={ ( value ) =>
												set( base + '.value', value )
											}
										/>
										<Button
											icon={ trash }
											isDestructive
											label={ sprintf(
												/* translators: %d: Row number. */
												__(
													'Remove row %d',
													'productboxes-mix-and-match-box-builder'
												),
												index + 1
											) }
											onClick={ () => remove( index ) }
											__next40pxDefaultSize
										/>
									</HStack>
									{ errors[ base + '.qty' ] ||
									errors[ base + '.value' ] ? (
										<Text isDestructive role="alert">
											{ errors[ base + '.qty' ] ||
												errors[ base + '.value' ] }
										</Text>
									) : null }
									{ isSizes ? (
										<SelectControl
											label={ __(
												'Tag',
												'productboxes-mix-and-match-box-builder'
											) }
											value={ row.tag || '' }
											options={ [
												{
													value: '',
													label: __(
														'No tag',
														'productboxes-mix-and-match-box-builder'
													),
												},
												{
													value: 'popular',
													label: __(
														'Most popular',
														'productboxes-mix-and-match-box-builder'
													),
												},
												{
													value: 'best_value',
													label: __(
														'Best value',
														'productboxes-mix-and-match-box-builder'
													),
												},
											] }
											onChange={ ( value ) =>
												set( base + '.tag', value )
											}
											__next40pxDefaultSize
											__nextHasNoMarginBottom
										/>
									) : null }
									{ ! isSizes && label ? (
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
								</VStack>
							</CardBody>
						</Card>
					);
				} ) }
				<div>
					<Button
						variant="secondary"
						icon={ plus }
						disabled={ rows.length >= MAX_ROWS }
						onClick={ add }
						__next40pxDefaultSize
					>
						{ isSizes
							? __(
									'Add size',
									'productboxes-mix-and-match-box-builder'
							  )
							: __(
									'Add tier',
									'productboxes-mix-and-match-box-builder'
							  ) }
					</Button>
				</div>
			</VStack>
		</PanelBody>
	);
}

// The discount a shopper gets for taking every item of a curated set.
function CuratedPanel( { draft, errors, dispatch } ) {
	const { money } = useAdmin();
	const formatMoney = useMoney();
	const decimals = Number.isInteger( money.decimals ) ? money.decimals : 2;
	const curated = curatedOf( draft.config );
	const kind = curated.discount_type;
	const panel = useOpenOnError(
		errors,
		[ 'curated.', 'box.allow_duplicates' ],
		true
	);
	const set = ( path, value ) => dispatch( { type: 'set', path, value } );
	// "%s box" reads oddly for a set, so a set price has no preview line.
	const label =
		kind === 'box_price'
			? ''
			: tierLabel(
					{ discount_type: kind, value: curated.value },
					formatMoney,
					( amount ) => toMinor( amount, decimals )
			  );
	const options = [
		{
			value: 'percent',
			label: __( 'Percent', 'productboxes-mix-and-match-box-builder' ),
		},
		{
			value: 'fixed_amount',
			label: __( 'Amount off', 'productboxes-mix-and-match-box-builder' ),
		},
		{
			value: 'box_price',
			label: __( 'Set price', 'productboxes-mix-and-match-box-builder' ),
		},
	];

	return (
		<PanelBody
			title={ __(
				'Full set discount',
				'productboxes-mix-and-match-box-builder'
			) }
			{ ...panel }
		>
			<VStack spacing={ 4 }>
				<ToggleGroupControl
					label={ __(
						'Discount type',
						'productboxes-mix-and-match-box-builder'
					) }
					isBlock
					value={ kind }
					onChange={ ( value ) =>
						set( 'curated.discount_type', value )
					}
					__nextHasNoMarginBottom
					__next40pxDefaultSize
				>
					{ options.map( ( option ) => (
						<ToggleGroupControlOption
							key={ option.value }
							value={ option.value }
							label={ option.label }
						/>
					) ) }
				</ToggleGroupControl>
				<NumberField
					label={
						kind === 'box_price'
							? __(
									'Price for the full set',
									'productboxes-mix-and-match-box-builder'
							  )
							: __(
									'Discount',
									'productboxes-mix-and-match-box-builder'
							  )
					}
					prefix={
						kind === 'percent' ? undefined : (
							<InputControlPrefixWrapper>
								{ moneyPrefix( money ) }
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
					value={ curated.value }
					error={ errors[ 'curated.value' ] }
					help={ __(
						'Shoppers get this only when they take every item.',
						'productboxes-mix-and-match-box-builder'
					) }
					onChange={ ( value ) => set( 'curated.value', value ) }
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
				{ errors[ 'box.allow_duplicates' ] ? (
					<Notice status="error" isDismissible={ false }>
						{ errors[ 'box.allow_duplicates' ] }
					</Notice>
				) : null }
			</VStack>
		</PanelBody>
	);
}

// How many suggestions a product page block offers, and what it is called.
function FbtPanel( { draft, errors, dispatch } ) {
	const fbt = fbtOf( draft.config );
	const panel = useOpenOnError( errors, [ 'fbt.' ], true );
	const set = ( path, value ) => dispatch( { type: 'set', path, value } );

	return (
		<PanelBody
			title={ __(
				'Block settings',
				'productboxes-mix-and-match-box-builder'
			) }
			{ ...panel }
		>
			<VStack spacing={ 4 }>
				<SelectControl
					label={ __(
						'Most suggestions',
						'productboxes-mix-and-match-box-builder'
					) }
					help={
						errors[ 'fbt.max' ] ||
						__(
							'Shoppers can add up to this many items with the product on the page.',
							'productboxes-mix-and-match-box-builder'
						)
					}
					value={ String( fbt.max ) }
					options={ [ 2, 3, 4 ].map( ( n ) => ( {
						value: String( n ),
						label: String( n ),
					} ) ) }
					onChange={ ( value ) => set( 'fbt.max', Number( value ) ) }
					__next40pxDefaultSize
					__nextHasNoMarginBottom
				/>
				<TextControl
					label={ __(
						'Block title',
						'productboxes-mix-and-match-box-builder'
					) }
					placeholder={ __(
						'Frequently bought together',
						'productboxes-mix-and-match-box-builder'
					) }
					help={ errors[ 'fbt.title' ] }
					maxLength={ FBT_TITLE_MAX }
					value={ fbt.title }
					onChange={ ( value ) => set( 'fbt.title', value ) }
					__next40pxDefaultSize
					__nextHasNoMarginBottom
				/>
			</VStack>
		</PanelBody>
	);
}

// What a product page block has to set: the block, its tiers and coupons.
function FbtRules( { draft, errors, dispatch } ) {
	const { box } = draft.config;
	const set = ( path, value ) => dispatch( { type: 'set', path, value } );

	return (
		<Panel>
			<FbtPanel draft={ draft } errors={ errors } dispatch={ dispatch } />
			<RowsEditor
				kind="tiers"
				draft={ draft }
				errors={ errors }
				dispatch={ dispatch }
			/>
			<PanelBody
				title={ __(
					'Other rules',
					'productboxes-mix-and-match-box-builder'
				) }
				initialOpen={ false }
			>
				<ToggleControl
					__nextHasNoMarginBottom
					label={ __(
						'Allow coupons on these items',
						'productboxes-mix-and-match-box-builder'
					) }
					help={ __(
						'When off, store coupons do not apply to them.',
						'productboxes-mix-and-match-box-builder'
					) }
					checked={ !! ( box && box.allow_coupons ) }
					onChange={ ( on ) => set( 'box.allow_coupons', on ) }
				/>
			</PanelBody>
		</Panel>
	);
}

// What a quiz has to set: the result, and whether store coupons apply. Box size, steps and extras don't apply.
function QuizRules( { draft, errors, dispatch } ) {
	const { box } = draft.config;
	return (
		<Panel>
			<QuizResult
				draft={ draft }
				errors={ errors }
				dispatch={ dispatch }
			/>
			<PanelBody
				title={ __(
					'Other rules',
					'productboxes-mix-and-match-box-builder'
				) }
				initialOpen={ false }
			>
				<ToggleControl
					__nextHasNoMarginBottom
					label={ __(
						'Allow coupons on this set',
						'productboxes-mix-and-match-box-builder'
					) }
					help={ __(
						'When off, store coupons do not apply to it.',
						'productboxes-mix-and-match-box-builder'
					) }
					checked={ !! ( box && box.allow_coupons ) }
					onChange={ ( on ) =>
						dispatch( {
							type: 'set',
							path: 'box.allow_coupons',
							value: on,
						} )
					}
				/>
			</PanelBody>
		</Panel>
	);
}

export default function RulesStep( { draft, errors, dispatch } ) {
	const { money } = useAdmin();
	const { config } = draft;
	const { box, extras } = config;
	const isCurated = config.type === 'curated';
	// Gift card names and the no-prices slip are asked in the step by step flow only.
	const stepsFlow = ! isCurated && config.design?.flow === 'steps';
	const giftNote = giftNoteOf( config );
	const set = ( path, value ) => dispatch( { type: 'set', path, value } );
	// These panels start closed, but open by themselves when a field in them has a problem.
	// A bundle's item count and price live here, so for a bundle this panel is the step.
	const rulesPanel = useOpenOnError(
		errors,
		[ 'box.', 'bundle.' ],
		config.type === 'bundle'
	);
	const extrasPanel = useOpenOnError( errors, [ 'extras.' ] );

	if ( config.type === 'quiz' ) {
		return (
			<QuizRules
				draft={ draft }
				errors={ errors }
				dispatch={ dispatch }
			/>
		);
	}

	// A product page block has its own few rules; box size, steps and extras don't apply.
	if ( config.type === 'fbt' ) {
		return (
			<FbtRules draft={ draft } errors={ errors } dispatch={ dispatch } />
		);
	}

	const pickType = ( type ) => {
		if ( type === config.type ) {
			return;
		}
		set( 'type', type );
	};
	const moneyAffix = ( content ) => (
		<InputControlPrefixWrapper>{ content }</InputControlPrefixWrapper>
	);
	const itemsAffix = ( content ) => (
		<InputControlSuffixWrapper>{ content }</InputControlSuffixWrapper>
	);

	return (
		<Panel>
			{ isCurated ? (
				<CuratedPanel
					draft={ draft }
					errors={ errors }
					dispatch={ dispatch }
				/>
			) : null }

			<PanelBody title={ boxRulesTitle( config ) } { ...rulesPanel }>
				<VStack spacing={ 5 }>
					{ isCurated ? null : (
						<RangeControl
							label={ __(
								'Box holds up to',
								'productboxes-mix-and-match-box-builder'
							) }
							value={ Number( box.capacity ) }
							min={ 1 }
							max={ 48 }
							help={
								errors[ 'box.capacity' ]
									? errors[ 'box.capacity' ]
									: sprintf(
											/* translators: %s: Number of slots. */
											__(
												'Shoppers see %s slots.',
												'productboxes-mix-and-match-box-builder'
											),
											String( box.capacity )
									  )
							}
							onChange={ ( value ) =>
								set( 'box.capacity', value )
							}
							__next40pxDefaultSize
							__nextHasNoMarginBottom
						/>
					) }
					{ config.type === 'tiered' ? (
						<RangeControl
							label={ __(
								'Minimum to check out',
								'productboxes-mix-and-match-box-builder'
							) }
							value={ Number( box.min_items ) }
							min={ 1 }
							max={ Number( box.capacity ) || 1 }
							help={
								errors[ 'box.min_items' ]
									? errors[ 'box.min_items' ]
									: __(
											'Below this the button stays locked.',
											'productboxes-mix-and-match-box-builder'
									  )
							}
							onChange={ ( value ) =>
								set( 'box.min_items', value )
							}
							__next40pxDefaultSize
							__nextHasNoMarginBottom
						/>
					) : null }
					{ config.type === 'bundle' ? (
						<HStack alignment="top" spacing={ 3 }>
							<NumberField
								label={ __(
									'Items in the bundle',
									'productboxes-mix-and-match-box-builder'
								) }
								suffix={ itemsAffix(
									__(
										'items',
										'productboxes-mix-and-match-box-builder'
									)
								) }
								value={ config.bundle.qty }
								error={ errors[ 'bundle.qty' ] }
								onChange={ ( value ) =>
									set( 'bundle.qty', value )
								}
							/>
							<NumberField
								label={ __(
									'Bundle price',
									'productboxes-mix-and-match-box-builder'
								) }
								prefix={ moneyAffix( moneyPrefix( money ) ) }
								value={ config.bundle.price }
								error={ errors[ 'bundle.price' ] }
								onChange={ ( value ) =>
									set( 'bundle.price', value )
								}
							/>
						</HStack>
					) : null }
					{ isCurated ? null : (
						<ToggleControl
							__nextHasNoMarginBottom
							label={ __(
								'Allow the same product twice',
								'productboxes-mix-and-match-box-builder'
							) }
							help={ __(
								'Limit how many of one product fit in a box.',
								'productboxes-mix-and-match-box-builder'
							) }
							checked={ box.allow_duplicates }
							onChange={ ( on ) =>
								set( 'box.allow_duplicates', on )
							}
						/>
					) }
					{ ! isCurated && box.allow_duplicates ? (
						<NumberField
							label={ __(
								'Max of one product',
								'productboxes-mix-and-match-box-builder'
							) }
							suffix={ itemsAffix(
								__(
									'per box',
									'productboxes-mix-and-match-box-builder'
								)
							) }
							value={ box.max_per_product }
							error={ errors[ 'box.max_per_product' ] }
							onChange={ ( value ) =>
								set( 'box.max_per_product', value )
							}
						/>
					) : null }
					{ ! isCurated && errors[ 'box.allow_duplicates' ] ? (
						<Notice status="error" isDismissible={ false }>
							{ errors[ 'box.allow_duplicates' ] }
						</Notice>
					) : null }
					{ isCurated ? null : (
						// A curated set greys sold-out items out and never hides them.
						<ToggleControl
							__nextHasNoMarginBottom
							label={ __(
								'Hide sold-out products',
								'productboxes-mix-and-match-box-builder'
							) }
							help={ __(
								'Otherwise they show as Sold out and can’t be added.',
								'productboxes-mix-and-match-box-builder'
							) }
							checked={ box.hide_sold_out }
							onChange={ ( on ) =>
								set( 'box.hide_sold_out', on )
							}
						/>
					) }
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __(
							'Allow coupons on this box',
							'productboxes-mix-and-match-box-builder'
						) }
						help={ __(
							'When off, store coupons do not apply to this box.',
							'productboxes-mix-and-match-box-builder'
						) }
						checked={ box.allow_coupons }
						onChange={ ( on ) => set( 'box.allow_coupons', on ) }
					/>
				</VStack>
			</PanelBody>

			{ config.type === 'tiered' ? (
				<RowsEditor
					kind="tiers"
					draft={ draft }
					errors={ errors }
					dispatch={ dispatch }
				/>
			) : null }
			{ config.type === 'fixed' ? (
				<RowsEditor
					kind="sizes"
					draft={ draft }
					errors={ errors }
					dispatch={ dispatch }
				/>
			) : null }

			<PanelBody title={ extrasTitle( extras ) } { ...extrasPanel }>
				<VStack spacing={ 5 }>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __(
							'Gift message',
							'productboxes-mix-and-match-box-builder'
						) }
						help={ __(
							'A text box under the box summary. Printed on the packing slip.',
							'productboxes-mix-and-match-box-builder'
						) }
						checked={ extras.gift_message }
						onChange={ ( on ) => set( 'extras.gift_message', on ) }
					/>
					{ stepsFlow && extras.gift_message ? (
						<ToggleControl
							__nextHasNoMarginBottom
							label={ __(
								'Ask who it’s to and from',
								'productboxes-mix-and-match-box-builder'
							) }
							help={ __(
								'Shoppers add To and From names to the card.',
								'productboxes-mix-and-match-box-builder'
							) }
							checked={ giftNote.names }
							onChange={ ( on ) =>
								set( 'extras.gift_note.names', on )
							}
						/>
					) : null }
					{ stepsFlow ? (
						<ToggleControl
							__nextHasNoMarginBottom
							label={ __(
								'Offer a packing slip without prices',
								'productboxes-mix-and-match-box-builder'
							) }
							help={ __(
								'Shoppers can ask for no prices on the packing slip. You’ll see it on the order.',
								'productboxes-mix-and-match-box-builder'
							) }
							checked={ giftNote.hide_prices }
							onChange={ ( on ) =>
								set( 'extras.gift_note.hide_prices', on )
							}
						/>
					) : null }
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __(
							'Gift wrap',
							'productboxes-mix-and-match-box-builder'
						) }
						help={ __(
							'Optional paid add-on.',
							'productboxes-mix-and-match-box-builder'
						) }
						checked={ extras.gift_wrap.enabled }
						onChange={ ( on ) =>
							set( 'extras.gift_wrap.enabled', on )
						}
					/>
					{ extras.gift_wrap.enabled ? (
						<NumberField
							label={ __(
								'Gift wrap fee',
								'productboxes-mix-and-match-box-builder'
							) }
							prefix={ moneyAffix( moneyPrefix( money ) ) }
							value={ extras.gift_wrap.fee }
							error={ errors[ 'extras.gift_wrap.fee' ] }
							onChange={ ( value ) =>
								set( 'extras.gift_wrap.fee', value )
							}
						/>
					) : null }
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __(
							'Free gift',
							'productboxes-mix-and-match-box-builder'
						) }
						help={ __(
							'Add a product at no charge once the box has enough items.',
							'productboxes-mix-and-match-box-builder'
						) }
						checked={ extras.free_gift.enabled }
						onChange={ ( on ) =>
							set( 'extras.free_gift.enabled', on )
						}
					/>
					{ extras.free_gift.enabled ? (
						<>
							<GiftProductField
								value={ extras.free_gift.product_id }
								error={
									errors[ 'extras.free_gift.product_id' ]
								}
								onChange={ ( id ) =>
									set( 'extras.free_gift.product_id', id )
								}
							/>
							<NumberField
								label={ __(
									'Unlocks at',
									'productboxes-mix-and-match-box-builder'
								) }
								suffix={ itemsAffix(
									__(
										'items',
										'productboxes-mix-and-match-box-builder'
									)
								) }
								value={ extras.free_gift.min_items }
								error={ errors[ 'extras.free_gift.min_items' ] }
								help={ __(
									'The gift goes in the cart with the box.',
									'productboxes-mix-and-match-box-builder'
								) }
								onChange={ ( value ) =>
									set( 'extras.free_gift.min_items', value )
								}
							/>
						</>
					) : null }
				</VStack>
			</PanelBody>

			<PanelBody
				title={ sprintf(
					/* translators: %s: Box type, such as "Buy more, save more". */
					__(
						'Box type: %s',
						'productboxes-mix-and-match-box-builder'
					),
					boxTypeTitle( config.type )
				) }
				initialOpen={ false }
			>
				<RadioControl
					label={ __(
						'Box type',
						'productboxes-mix-and-match-box-builder'
					) }
					hideLabelFromVision
					help={ __(
						'How the discount works. You can switch any time before the first order.',
						'productboxes-mix-and-match-box-builder'
					) }
					selected={ config.type }
					onChange={ pickType }
					options={ [
						{
							value: 'tiered',
							description: __(
								'Shoppers fill one box. More items unlock a bigger discount.',
								'productboxes-mix-and-match-box-builder'
							),
						},
						{
							value: 'fixed',
							description: __(
								'Shoppers choose a box size, then fill every slot.',
								'productboxes-mix-and-match-box-builder'
							),
						},
						{
							value: 'bundle',
							description: __(
								'A set number of items for one price.',
								'productboxes-mix-and-match-box-builder'
							),
						},
						{
							value: 'curated',
							description: __(
								'A ready-made set you choose. Taking the whole set saves more.',
								'productboxes-mix-and-match-box-builder'
							),
						},
					].map( ( option ) => ( {
						...option,
						label: boxTypeTitle( option.value ),
					} ) ) }
				/>
			</PanelBody>
		</Panel>
	);
}
