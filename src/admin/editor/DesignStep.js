import {
	Button,
	ColorIndicator,
	ColorPalette,
	Notice,
	Panel,
	PanelBody,
	RangeControl,
	SelectControl,
	TextControl,
	TextareaControl,
	ToggleControl,
} from '@wordpress/components';
import { useMemo, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { getTheme } from '../api';
import { useRequest } from '../hooks';
import {
	BoxControl,
	ToggleGroupControl,
	ToggleGroupControlOption,
} from '../components/wp';
import BoxImageField from './BoxImageField';
import {
	DESIGN_DEFAULTS,
	normalizeDesign,
	TEMPLATES,
	templateColors,
	templateFixes,
} from './design-defaults';

const FONT_OPTIONS = [
	[ '', 'Template default' ],
	[ 'theme', 'Theme font' ],
	[ 'bricolage-grotesque', 'Bricolage Grotesque' ],
	[ 'inter-tight', 'Inter Tight' ],
	[ 'plus-jakarta-sans', 'Plus Jakarta Sans' ],
	[ 'fraunces', 'Fraunces' ],
	[ 'dm-sans', 'DM Sans' ],
	[ 'outfit', 'Outfit' ],
	[ 'inter', 'Inter' ],
	[ 'space-grotesk', 'Space Grotesk' ],
	[ 'figtree', 'Figtree' ],
	[ 'system', 'System font' ],
].map( ( [ value, label ] ) => ( { value, label } ) );

const COLOR_FIELDS = [
	[ 'accent', 'Accent and main button' ],
	[ 'button_text', 'Button text' ],
	[ 'background', 'Background' ],
	[ 'surface', 'Cards and image tiles' ],
	[ 'text', 'Text' ],
	[ 'muted', 'Secondary text' ],
	[ 'savings', 'Savings text' ],
];

// Box types that draw their own view instead of the product grid and box summary.
const CUSTOM_VIEWS = [ 'curated', 'fbt', 'quiz' ];

// The padding of the add-ons card on a product page, as in storefront.css.
const FBT_PADDING = '16px';

function DesignToggle( { label, help, value, onChange, options } ) {
	return (
		<ToggleGroupControl
			label={ label }
			help={ help }
			isBlock
			value={ value }
			onChange={ onChange }
			__nextHasNoMarginBottom
			__next40pxDefaultSize
		>
			{ options.map( ( [ text, id ] ) => (
				<ToggleGroupControlOption
					key={ id }
					value={ id }
					label={ text }
				/>
			) ) }
		</ToggleGroupControl>
	);
}

/**
 * Templates as small pictures of their look: page, card and button colours.
 * Real radio inputs underneath, so arrow keys and screen readers work as usual.
 *
 * @param {Object}   props
 * @param {Array}    props.templates Templates to offer.
 * @param {string}   props.value     Picked template id.
 * @param {Function} props.onChange  Called with the new id.
 */
function TemplateCards( { templates, value, onChange } ) {
	return (
		<fieldset className="mmbb-tpl">
			<legend className="mmbb-tpl__legend">
				{ __( 'Template', 'productboxes-mix-and-match-box-builder' ) }
			</legend>
			<div className="mmbb-tpl__grid">
				{ templates.map( ( item ) => {
					const { colors } = item;
					return (
						<label
							key={ item.id }
							className="mmbb-tpl__card"
							htmlFor={ 'mmbb-tpl-' + item.id }
							data-picked={
								item.id === value ? 'true' : undefined
							}
						>
							<input
								type="radio"
								id={ 'mmbb-tpl-' + item.id }
								name="mmbb-template"
								className="mmbb-tpl__input"
								value={ item.id }
								checked={ item.id === value }
								onChange={ () => onChange( item.id ) }
							/>
							<span
								className="mmbb-tpl__art"
								aria-hidden="true"
								style={ { background: colors.background } }
							>
								<span
									className="mmbb-tpl__line"
									style={ { background: colors.text } }
								/>
								<span className="mmbb-tpl__tiles">
									<span
										style={ { background: colors.surface } }
									/>
									<span
										style={ { background: colors.surface } }
									/>
									<span
										style={ { background: colors.surface } }
									/>
								</span>
								<span
									className="mmbb-tpl__btn"
									style={ { background: colors.accent } }
								/>
							</span>
							<span className="mmbb-tpl__name">
								{ item.name }
							</span>
						</label>
					);
				} ) }
			</div>
		</fieldset>
	);
}

const preset = ( slug, type ) => `var(--wp--preset--${ type }--${ slug })`;

function lightness( color ) {
	const match = /^#([0-9a-f]{6})$/i.exec( color || '' );
	if ( ! match ) {
		return -1;
	}
	const value = match[ 1 ];
	return [ 0, 2, 4 ].reduce(
		( total, index ) =>
			total +
			parseInt( value.slice( index, index + 2 ), 16 ) *
				[ 0.2126, 0.7152, 0.0722 ][ index / 2 ],
		0
	);
}

function buttonRadius( button ) {
	const value = button?.border?.radius;
	const radius = typeof value === 'object' ? value?.topLeft : value;
	const parsed = parseFloat( radius );
	return Number.isFinite( parsed )
		? Math.max( 0, Math.min( 32, parsed ) )
		: null;
}

export default function DesignStep( { draft, dispatch } ) {
	const design = normalizeDesign( draft.config.design );
	const [ tab, setTab ] = useState( 'template' );
	const [ editing, setEditing ] = useState( 'accent' );
	const [ matched, setMatched ] = useState( false );
	const [ confirmReset, setConfirmReset ] = useState( false );
	const theme = useRequest(
		() =>
			typeof getTheme === 'function'
				? getTheme()
				: Promise.resolve( {
						palette: [],
						font_families: [],
						font_sizes: [],
						can_custom_css: false,
				  } ),
		[]
	);
	const set = ( path, value ) =>
		dispatch( { type: 'set', path: 'design.' + path, value } );
	const palette = useMemo(
		() =>
			( theme.data?.palette || [] ).map( ( item ) => ( {
				name: item.name,
				color: item.value,
			} ) ),
		[ theme.data ]
	);
	const fonts = useMemo(
		() => [
			...FONT_OPTIONS,
			...( theme.data?.font_families || [] ).map( ( item ) => ( {
				label: sprintf(
					/* translators: %s: Font family name from the active theme. */
					__( 'Theme: %s', 'productboxes-mix-and-match-box-builder' ),
					item.name
				),
				value: preset( item.slug, 'font-family' ),
			} ) ),
		],
		[ theme.data ]
	);

	const matchTheme = () => {
		const colors = theme.data?.palette || [];
		const find = ( slug ) => colors.find( ( item ) => item.slug === slug );
		const contrast = find( 'contrast' ) || colors[ 0 ];
		const base =
			find( 'base' ) ||
			colors.find( ( item ) => item.value?.toLowerCase() === '#ffffff' );
		const accent = colors
			.filter( ( item ) => /^accent/.test( item.slug ) )
			.sort(
				( a, b ) => lightness( b.value ) - lightness( a.value )
			)[ 0 ];
		const colorValue = ( item, fallback ) => {
			if ( ! item ) {
				return fallback;
			}
			return design.sync_theme
				? preset( item.slug, 'color' )
				: item.value;
		};
		set( 'colors', {
			...design.colors,
			accent: colorValue( contrast, design.colors.accent ),
			// Recomputed from the new accent, so the button text stays readable.
			button_text: '',
			text: colorValue( contrast, design.colors.text ),
			background: colorValue( base, design.colors.background ),
			surface: colorValue( accent, design.colors.surface ),
		} );
		const fallbackFont = theme.data?.font_families?.[ 0 ];
		const themeFont = ( fontValue ) => {
			if (
				/^var\(--wp--preset--font-family--[a-z0-9-]+\)$/.test(
					fontValue || ''
				)
			) {
				return fontValue;
			}
			return fallbackFont && design.sync_theme
				? preset( fallbackFont.slug, 'font-family' )
				: 'theme';
		};
		set(
			'typography.heading_font',
			themeFont( theme.data?.typography?.heading )
		);
		set(
			'typography.body_font',
			themeFont( theme.data?.typography?.body )
		);
		const radius = buttonRadius( theme.data?.button );
		if ( radius !== null ) {
			set( 'buttons.radius', radius );
		}
		setMatched( true );
	};

	// Clear every style choice so the template's own colours, fonts and shapes apply again.
	// Partial resets left a stale card or text colour behind, which could be unreadable on
	// the new template's background.
	// What the storefront shows for each colour: the merchant's pick, else the template's own.
	const fallbackColors = templateColors( design.template );
	const shownColor = ( key ) => design.colors[ key ] || fallbackColors[ key ];

	// One edit, so a single Undo brings every style choice back.
	const resetStyle = () =>
		dispatch( {
			type: 'patch',
			values: Object.fromEntries(
				[ 'colors', 'typography', 'buttons', 'cards' ].map( ( key ) => [
					'design.' + key,
					{ ...DESIGN_DEFAULTS[ key ] },
				] )
			),
		} );
	const fixed = templateFixes( design.template );
	const type = draft.config.type || 'tiered';
	const fbt = type === 'fbt';
	// Tiered, fixed and bundle boxes show the product grid, the box summary and its slots.
	// A curated set, add-ons and a quiz draw their own view, so those options do nothing there.
	const browse = ! CUSTOM_VIEWS.includes( type );
	// Add-ons are one small card, so padding made for a full page does not apply to them:
	// a side left at that default shows the card's own padding.
	const padding = fbt
		? Object.fromEntries(
				Object.entries( design.spacing.padding ).map(
					( [ side, value ] ) => [
						side,
						value === DESIGN_DEFAULTS.spacing.padding[ side ]
							? FBT_PADDING
							: value,
					]
				)
		  )
		: design.spacing.padding;
	const has = ( key ) => ! fixed.includes( key );
	// Boxes from before the redesign keep their headline and intro at the top of the design;
	// the storefront still shows those when the newer fields are empty, so the fields show them too.
	const legacy = draft.config.design || {};
	const shownText = ( field ) =>
		design.content[ field ] || legacy[ field ] || '';
	const setText = ( field, value ) => {
		if ( ! legacy[ field ] ) {
			set( 'content.' + field, value );
			return;
		}
		// One edit that moves the text to its new home, so undo takes it back in one step.
		dispatch( {
			type: 'set',
			path: 'design',
			value: {
				...legacy,
				[ field ]: '',
				content: { ...( legacy.content || {} ), [ field ]: value },
			},
		} );
	};
	const options = ( values ) =>
		values.map( ( value ) => ( { value, label: value } ) );

	return (
		<div className="mmbb-design">
			<div className="mmbb-design__tabs">
				<DesignToggle
					label={ __(
						'Design settings',
						'productboxes-mix-and-match-box-builder'
					) }
					value={ tab }
					onChange={ setTab }
					options={ [
						[
							__(
								'Template',
								'productboxes-mix-and-match-box-builder'
							),
							'template',
						],
						[
							__(
								'Style',
								'productboxes-mix-and-match-box-builder'
							),
							'style',
						],
						[
							__(
								'Content',
								'productboxes-mix-and-match-box-builder'
							),
							'content',
						],
					] }
				/>
			</div>

			{ tab === 'template' ? (
				<div className="mmbb-design__pane">
					<p>
						{ __(
							'Pick a starting look. Your style settings stay when you switch.',
							'productboxes-mix-and-match-box-builder'
						) }
					</p>
					<TemplateCards
						templates={ TEMPLATES }
						value={ design.template }
						onChange={ ( value ) => set( 'template', value ) }
					/>
					{ browse ? (
						<DesignToggle
							label={ __(
								'Shopping flow',
								'productboxes-mix-and-match-box-builder'
							) }
							help={ __(
								'Step by step shows the box size, items, gift note and review one at a time. Good for gift boxes.',
								'productboxes-mix-and-match-box-builder'
							) }
							value={ design.flow }
							onChange={ ( value ) => set( 'flow', value ) }
							options={ [
								[
									__(
										'One page',
										'productboxes-mix-and-match-box-builder'
									),
									'page',
								],
								[
									__(
										'Step by step',
										'productboxes-mix-and-match-box-builder'
									),
									'steps',
								],
							] }
						/>
					) : null }
					<p className="mmbb-design__next">
						{ __(
							'Next, open Style to change colours and fonts, or Content to change the words shoppers see.',
							'productboxes-mix-and-match-box-builder'
						) }
					</p>
				</div>
			) : null }

			{ tab === 'style' ? (
				<>
					<div className="mmbb-design__match">
						<div className="mmbb-design__match-text">
							<strong>
								{ __(
									'Match my site',
									'productboxes-mix-and-match-box-builder'
								) }
							</strong>
							<small>
								{ sprintf(
									/* translators: %s: Active WordPress theme name. */
									__(
										'Active theme: %s',
										'productboxes-mix-and-match-box-builder'
									),
									theme.data?.name ||
										__(
											'Loading…',
											'productboxes-mix-and-match-box-builder'
										)
								) }
							</small>
						</div>
						<Button
							variant="secondary"
							disabled={ ! theme.data }
							onClick={ matchTheme }
						>
							{ __(
								'Match',
								'productboxes-mix-and-match-box-builder'
							) }
						</Button>
						<ToggleControl
							label={ __(
								'Keep in sync with my theme',
								'productboxes-mix-and-match-box-builder'
							) }
							help={ __(
								'Colours and fonts update when you change your theme.',
								'productboxes-mix-and-match-box-builder'
							) }
							checked={ design.sync_theme }
							onChange={ ( value ) => set( 'sync_theme', value ) }
							__nextHasNoMarginBottom
						/>
						{ matched ? (
							<Notice status="success" isDismissible={ false }>
								{ __(
									'Now using your theme’s colours, fonts and button shape.',
									'productboxes-mix-and-match-box-builder'
								) }
							</Notice>
						) : null }
					</div>
					{ fixed.length ? (
						<Notice status="info" isDismissible={ false }>
							{ __(
								'This template sets some options itself, so they are hidden. Pick another template to change them.',
								'productboxes-mix-and-match-box-builder'
							) }
						</Notice>
					) : null }

					<Panel>
						<PanelBody
							title={ __(
								'Colours',
								'productboxes-mix-and-match-box-builder'
							) }
							initialOpen
						>
							<div className="mmbb-design__colors">
								{ COLOR_FIELDS.map( ( [ key, label ] ) => (
									<Button
										key={ key }
										variant={
											editing === key
												? 'secondary'
												: 'tertiary'
										}
										onClick={ () => setEditing( key ) }
									>
										<ColorIndicator
											colorValue={ shownColor( key ) }
										/>
										{ label }
									</Button>
								) ) }
							</div>
							<ColorPalette
								colors={ palette }
								value={ shownColor( editing ) }
								onChange={ ( value ) =>
									set( 'colors.' + editing, value || '' )
								}
							/>
							{ design.colors[ editing ] ? (
								<Button
									variant="link"
									onClick={ () =>
										set( 'colors.' + editing, '' )
									}
								>
									{ __(
										'Use the template colour',
										'productboxes-mix-and-match-box-builder'
									) }
								</Button>
							) : (
								<small>
									{ __(
										'Using the template colour. Pick another to change it.',
										'productboxes-mix-and-match-box-builder'
									) }
								</small>
							) }
						</PanelBody>
						<PanelBody
							title={ __(
								'Typography',
								'productboxes-mix-and-match-box-builder'
							) }
							initialOpen={ false }
						>
							{ ! fbt ? (
								<SelectControl
									label={ __(
										'Heading font',
										'productboxes-mix-and-match-box-builder'
									) }
									value={ design.typography.heading_font }
									options={ fonts }
									onChange={ ( value ) =>
										set( 'typography.heading_font', value )
									}
									__nextHasNoMarginBottom
								/>
							) : null }
							<SelectControl
								label={ __(
									'Body font',
									'productboxes-mix-and-match-box-builder'
								) }
								value={ design.typography.body_font }
								options={ fonts }
								onChange={ ( value ) =>
									set( 'typography.body_font', value )
								}
								__nextHasNoMarginBottom
							/>
							{ ! fbt && has( 'typography.heading_size' ) ? (
								<RangeControl
									label={ __(
										'Heading size',
										'productboxes-mix-and-match-box-builder'
									) }
									value={ design.typography.heading_size }
									min={ 32 }
									max={ 96 }
									onChange={ ( value ) =>
										set(
											'typography.heading_size',
											value || 68
										)
									}
								/>
							) : null }
							{ ! fbt ? (
								<SelectControl
									label={ __(
										'Heading weight',
										'productboxes-mix-and-match-box-builder'
									) }
									value={ String(
										design.typography.heading_weight
									) }
									options={ options( [
										400, 500, 600, 700, 800,
									] ).map( ( item ) => ( {
										...item,
										value: String( item.value ),
										label: String( item.label ),
									} ) ) }
									onChange={ ( value ) =>
										set(
											'typography.heading_weight',
											Number( value )
										)
									}
									__nextHasNoMarginBottom
								/>
							) : null }
							<ToggleControl
								label={ __(
									'Uppercase button text',
									'productboxes-mix-and-match-box-builder'
								) }
								checked={ design.typography.button_uppercase }
								onChange={ ( value ) =>
									set( 'typography.button_uppercase', value )
								}
								__nextHasNoMarginBottom
							/>
						</PanelBody>
						<PanelBody
							title={ __(
								'Buttons',
								'productboxes-mix-and-match-box-builder'
							) }
							initialOpen={ false }
						>
							{ browse ? (
								<DesignToggle
									label={ __(
										'Add button style',
										'productboxes-mix-and-match-box-builder'
									) }
									value={ design.buttons.style }
									onChange={ ( value ) =>
										set( 'buttons.style', value )
									}
									options={ [
										[
											__(
												'Fill',
												'productboxes-mix-and-match-box-builder'
											),
											'fill',
										],
										[
											__(
												'Outline',
												'productboxes-mix-and-match-box-builder'
											),
											'outline',
										],
										[
											__(
												'Soft',
												'productboxes-mix-and-match-box-builder'
											),
											'soft',
										],
									] }
								/>
							) : null }
							<DesignToggle
								label={ __(
									'Size',
									'productboxes-mix-and-match-box-builder'
								) }
								value={ design.buttons.size }
								onChange={ ( value ) =>
									set( 'buttons.size', value )
								}
								options={ [
									[ 'S', 's' ],
									[ 'M', 'm' ],
									[ 'L', 'l' ],
								] }
							/>
							{ has( 'buttons.radius' ) ? (
								<RangeControl
									label={ __(
										'Corner radius',
										'productboxes-mix-and-match-box-builder'
									) }
									value={ design.buttons.radius }
									min={ 0 }
									max={ 32 }
									onChange={ ( value ) =>
										set( 'buttons.radius', value )
									}
								/>
							) : null }
						</PanelBody>
						{ ! fbt ? (
							<PanelBody
								title={ __(
									'Product cards',
									'productboxes-mix-and-match-box-builder'
								) }
								initialOpen={ false }
							>
								{ browse && has( 'cards.columns' ) ? (
									<RangeControl
										label={ __(
											'Products per row',
											'productboxes-mix-and-match-box-builder'
										) }
										value={ design.cards.columns }
										min={ 2 }
										max={ 5 }
										onChange={ ( value ) =>
											set( 'cards.columns', value )
										}
									/>
								) : null }
								{ browse ? (
									<>
										<DesignToggle
											label={ __(
												'Image shape',
												'productboxes-mix-and-match-box-builder'
											) }
											value={ design.cards.image_ratio }
											onChange={ ( value ) =>
												set(
													'cards.image_ratio',
													value
												)
											}
											options={ [
												[
													__(
														'Square',
														'productboxes-mix-and-match-box-builder'
													),
													'1/1',
												],
												[
													__(
														'Portrait',
														'productboxes-mix-and-match-box-builder'
													),
													'4/5',
												],
												[
													__(
														'Wide',
														'productboxes-mix-and-match-box-builder'
													),
													'4/3',
												],
											] }
										/>
										<DesignToggle
											label={ __(
												'Image fit',
												'productboxes-mix-and-match-box-builder'
											) }
											value={ design.cards.image_fit }
											onChange={ ( value ) =>
												set( 'cards.image_fit', value )
											}
											options={ [
												[
													__(
														'Fill',
														'productboxes-mix-and-match-box-builder'
													),
													'cover',
												],
												[
													__(
														'Fit',
														'productboxes-mix-and-match-box-builder'
													),
													'contain',
												],
											] }
										/>
									</>
								) : null }
								{ has( 'cards.radius' ) ? (
									<RangeControl
										label={ __(
											'Card corner radius',
											'productboxes-mix-and-match-box-builder'
										) }
										value={ design.cards.radius }
										min={ 0 }
										max={ 32 }
										onChange={ ( value ) =>
											set( 'cards.radius', value )
										}
									/>
								) : null }
								{ has( 'cards.shadow' ) ? (
									<SelectControl
										label={ __(
											'Card shadow',
											'productboxes-mix-and-match-box-builder'
										) }
										value={ design.cards.shadow }
										options={ options( [
											'none',
											'soft',
											'strong',
										] ) }
										onChange={ ( value ) =>
											set( 'cards.shadow', value )
										}
										__nextHasNoMarginBottom
									/>
								) : null }
								{ browse ? (
									<>
										<ToggleControl
											label={ __(
												'Show compare-at price',
												'productboxes-mix-and-match-box-builder'
											) }
											checked={
												design.cards.show_compare_price
											}
											onChange={ ( value ) =>
												set(
													'cards.show_compare_price',
													value
												)
											}
											__nextHasNoMarginBottom
										/>
										<ToggleControl
											label={ __(
												'Show sale badge',
												'productboxes-mix-and-match-box-builder'
											) }
											checked={
												design.cards.show_sale_badge
											}
											onChange={ ( value ) =>
												set(
													'cards.show_sale_badge',
													value
												)
											}
											__nextHasNoMarginBottom
										/>
									</>
								) : null }
							</PanelBody>
						) : null }
						{ browse ? (
							<PanelBody
								title={ __(
									'Box summary',
									'productboxes-mix-and-match-box-builder'
								) }
								initialOpen={ false }
							>
								{ has( 'summary.position' ) ? (
									<DesignToggle
										label={ __(
											'Where the box sits',
											'productboxes-mix-and-match-box-builder'
										) }
										value={ design.summary.position }
										onChange={ ( value ) =>
											set( 'summary.position', value )
										}
										options={ [
											[
												__(
													'Left',
													'productboxes-mix-and-match-box-builder'
												),
												'left',
											],
											[
												__(
													'Right',
													'productboxes-mix-and-match-box-builder'
												),
												'right',
											],
											[
												__(
													'Bottom bar',
													'productboxes-mix-and-match-box-builder'
												),
												'bar',
											],
										] }
									/>
								) : null }
								<DesignToggle
									label={ __(
										'Progress',
										'productboxes-mix-and-match-box-builder'
									) }
									value={ design.summary.progress }
									onChange={ ( value ) =>
										set( 'summary.progress', value )
									}
									options={ [
										[
											__(
												'Bar',
												'productboxes-mix-and-match-box-builder'
											),
											'bar',
										],
										[
											__(
												'Segments',
												'productboxes-mix-and-match-box-builder'
											),
											'segments',
										],
									] }
								/>
								<DesignToggle
									label={ __(
										'Box slots',
										'productboxes-mix-and-match-box-builder'
									) }
									value={ design.summary.slots }
									onChange={ ( value ) =>
										set( 'summary.slots', value )
									}
									options={ [
										[
											__(
												'Photos',
												'productboxes-mix-and-match-box-builder'
											),
											'photos',
										],
										[
											__(
												'Numbers',
												'productboxes-mix-and-match-box-builder'
											),
											'numbers',
										],
									] }
								/>
							</PanelBody>
						) : null }
						<PanelBody
							title={ __(
								'Spacing and width',
								'productboxes-mix-and-match-box-builder'
							) }
							initialOpen={ false }
						>
							{ ! fbt ? (
								<SelectControl
									label={ __(
										'Width',
										'productboxes-mix-and-match-box-builder'
									) }
									value={ design.spacing.width }
									options={ [
										{
											value: 'content',
											label: __(
												'Theme content width',
												'productboxes-mix-and-match-box-builder'
											),
										},
										{
											value: 'wide',
											label: __(
												'Wide',
												'productboxes-mix-and-match-box-builder'
											),
										},
										{
											value: 'full',
											label: __(
												'Full width',
												'productboxes-mix-and-match-box-builder'
											),
										},
									] }
									onChange={ ( value ) =>
										set( 'spacing.width', value )
									}
									__nextHasNoMarginBottom
								/>
							) : null }
							<BoxControl
								label={ __(
									'Padding',
									'productboxes-mix-and-match-box-builder'
								) }
								values={ padding }
								__next40pxDefaultSize
								onChange={ ( value ) =>
									set( 'spacing.padding', value )
								}
							/>
						</PanelBody>
						<PanelBody
							title={ __(
								'Advanced',
								'productboxes-mix-and-match-box-builder'
							) }
							initialOpen={ false }
						>
							<TextControl
								label={ __(
									'Extra CSS class',
									'productboxes-mix-and-match-box-builder'
								) }
								value={ design.advanced.css_class }
								__next40pxDefaultSize
								onChange={ ( value ) =>
									set( 'advanced.css_class', value )
								}
								__nextHasNoMarginBottom
							/>
							{ theme.data?.can_custom_css ? (
								<TextareaControl
									label={ __(
										'Custom CSS',
										'productboxes-mix-and-match-box-builder'
									) }
									help={ __(
										'Applies only to this box.',
										'productboxes-mix-and-match-box-builder'
									) }
									value={ design.advanced.custom_css }
									onChange={ ( value ) =>
										set( 'advanced.custom_css', value )
									}
									__nextHasNoMarginBottom
								/>
							) : null }
						</PanelBody>
					</Panel>
					<div className="mmbb-design__pane mmbb-design__reset">
						{ confirmReset ? (
							<Notice
								status="warning"
								isDismissible={ false }
								actions={ [
									{
										label: __(
											'Reset style',
											'productboxes-mix-and-match-box-builder'
										),
										variant: 'primary',
										onClick: () => {
											resetStyle();
											setConfirmReset( false );
										},
									},
									{
										label: __(
											'Cancel',
											'productboxes-mix-and-match-box-builder'
										),
										variant: 'tertiary',
										onClick: () => setConfirmReset( false ),
									},
								] }
							>
								{ __(
									'This clears your colours, fonts, buttons and card settings, and uses the template’s own again. You can undo it.',
									'productboxes-mix-and-match-box-builder'
								) }
							</Notice>
						) : (
							<Button
								variant="tertiary"
								isDestructive
								onClick={ () => setConfirmReset( true ) }
							>
								{ __(
									'Reset style to template defaults',
									'productboxes-mix-and-match-box-builder'
								) }
							</Button>
						) }
					</div>
				</>
			) : null }

			{ tab === 'content' ? (
				<div className="mmbb-design__pane">
					<BoxImageField
						value={ draft.config.image_id || 0 }
						onChange={ ( value ) =>
							dispatch( {
								type: 'set',
								path: 'image_id',
								value,
							} )
						}
					/>
					{ ! fbt ? (
						<>
							<ToggleControl
								label={ __(
									'Show headline',
									'productboxes-mix-and-match-box-builder'
								) }
								checked={ design.content.show_headline }
								onChange={ ( value ) =>
									set( 'content.show_headline', value )
								}
								__nextHasNoMarginBottom
							/>
							{ design.content.show_headline ? (
								<TextareaControl
									label={ __(
										'Headline',
										'productboxes-mix-and-match-box-builder'
									) }
									value={ shownText( 'headline' ) }
									placeholder={ draft.title }
									help={ __(
										'Leave empty to show the box name.',
										'productboxes-mix-and-match-box-builder'
									) }
									onChange={ ( value ) =>
										setText( 'headline', value )
									}
									__nextHasNoMarginBottom
								/>
							) : null }
							<ToggleControl
								label={ __(
									'Show short intro',
									'productboxes-mix-and-match-box-builder'
								) }
								checked={ design.content.show_intro }
								onChange={ ( value ) =>
									set( 'content.show_intro', value )
								}
								__nextHasNoMarginBottom
							/>
							{ design.content.show_intro ? (
								<TextareaControl
									label={ __(
										'Short intro',
										'productboxes-mix-and-match-box-builder'
									) }
									value={ shownText( 'intro' ) }
									onChange={ ( value ) =>
										setText( 'intro', value )
									}
									__nextHasNoMarginBottom
								/>
							) : null }
						</>
					) : null }
					{ type === 'tiered' ? (
						<ToggleControl
							label={ __(
								'Show discount graph',
								'productboxes-mix-and-match-box-builder'
							) }
							checked={ design.summary.show_ladder }
							onChange={ ( value ) =>
								set( 'summary.show_ladder', value )
							}
							__nextHasNoMarginBottom
						/>
					) : null }
					{ ! fbt ? (
						<ToggleControl
							label={ __(
								'Show sticker',
								'productboxes-mix-and-match-box-builder'
							) }
							checked={ design.show_stickers }
							onChange={ ( value ) =>
								set( 'show_stickers', value )
							}
							__nextHasNoMarginBottom
						/>
					) : null }
					{ browse ? (
						<>
							<ToggleControl
								label={ __(
									'Show sort menu',
									'productboxes-mix-and-match-box-builder'
								) }
								help={ __(
									'Lets shoppers sort products by price or name.',
									'productboxes-mix-and-match-box-builder'
								) }
								checked={ design.content.show_sort !== false }
								onChange={ ( value ) =>
									set( 'content.show_sort', value )
								}
								__nextHasNoMarginBottom
							/>
							<TextControl
								label={ __(
									'Add button',
									'productboxes-mix-and-match-box-builder'
								) }
								value={ design.content.add_label }
								placeholder={ __(
									'Add to box',
									'productboxes-mix-and-match-box-builder'
								) }
								__next40pxDefaultSize
								onChange={ ( value ) =>
									set( 'content.add_label', value )
								}
								__nextHasNoMarginBottom
							/>
						</>
					) : null }
					{ ! fbt ? (
						<TextControl
							label={ __(
								'Cart button',
								'productboxes-mix-and-match-box-builder'
							) }
							value={ design.content.cart_label }
							placeholder={ __(
								'Add box to cart',
								'productboxes-mix-and-match-box-builder'
							) }
							help={ __(
								'Leave empty to use the default.',
								'productboxes-mix-and-match-box-builder'
							) }
							__next40pxDefaultSize
							onChange={ ( value ) =>
								set( 'content.cart_label', value )
							}
							__nextHasNoMarginBottom
						/>
					) : null }
				</div>
			) : null }
		</div>
	);
}
