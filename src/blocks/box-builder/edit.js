import * as components from '@wordpress/components';
import { InspectorControls, useBlockProps } from '@wordpress/block-editor';
import { useEffect, useMemo, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import Builder from '../../storefront/Builder';
import { getPlaceableCampaigns, getPreview } from './api';

const {
	Button,
	Notice,
	PanelBody,
	Placeholder,
	SelectControl,
	Spinner,
	ToggleControl,
} = components;
// Stable names arrived after WordPress 6.6, which only has the experimental ones.
const ToggleGroupControl =
	components.ToggleGroupControl ||
	components.__experimentalToggleGroupControl;
const ToggleGroupControlOption =
	components.ToggleGroupControlOption ||
	components.__experimentalToggleGroupControlOption;

const NEW_URL = 'admin.php?page=mmbb-campaigns&action=new';
const editUrl = ( id ) =>
	`admin.php?page=mmbb-campaigns&action=edit&id=${ id }`;

const templateOptions = () => [
	{
		value: '',
		label: __(
			'Use box template',
			'productboxes-mix-and-match-box-builder'
		),
	},
	{
		value: 'spotlight',
		label: __( 'Spotlight', 'productboxes-mix-and-match-box-builder' ),
	},
	{
		value: 'clean',
		label: __( 'Clean list', 'productboxes-mix-and-match-box-builder' ),
	},
	{
		value: 'steps',
		label: __( 'Guided steps', 'productboxes-mix-and-match-box-builder' ),
	},
	{
		value: 'gift',
		label: __( 'Gift tray', 'productboxes-mix-and-match-box-builder' ),
	},
	{
		value: 'bold',
		label: __( 'Color block', 'productboxes-mix-and-match-box-builder' ),
	},
	{
		value: 'pastel',
		label: __( 'Pastel', 'productboxes-mix-and-match-box-builder' ),
	},
	{
		value: 'editorial',
		label: __( 'Editorial', 'productboxes-mix-and-match-box-builder' ),
	},
	{
		value: 'night',
		label: __( 'Night', 'productboxes-mix-and-match-box-builder' ),
	},
	{
		value: 'split',
		label: __( 'Split screen', 'productboxes-mix-and-match-box-builder' ),
	},
	{
		value: 'compact',
		label: __( 'Compact card', 'productboxes-mix-and-match-box-builder' ),
	},
];

function typeLabel( type ) {
	const labels = {
		tiered: __(
			'Buy more, save more',
			'productboxes-mix-and-match-box-builder'
		),
		fixed: __( 'Build a box', 'productboxes-mix-and-match-box-builder' ),
		bundle: __( 'X for $Y deal', 'productboxes-mix-and-match-box-builder' ),
		curated: __(
			'Product bundle',
			'productboxes-mix-and-match-box-builder'
		),
		fbt: __(
			'Frequently bought together',
			'productboxes-mix-and-match-box-builder'
		),
		quiz: __(
			'Product finder quiz',
			'productboxes-mix-and-match-box-builder'
		),
	};
	return labels[ type ] || type;
}

function useCampaigns() {
	const [ campaigns, setCampaigns ] = useState( null );
	useEffect( () => {
		let live = true;
		getPlaceableCampaigns()
			.then( ( list ) => live && setCampaigns( list ) )
			.catch( () => live && setCampaigns( [] ) );
		return () => {
			live = false;
		};
	}, [] );
	return campaigns;
}

function usePreview( campaignId ) {
	const [ state, setState ] = useState( { payload: null, error: false } );
	useEffect( () => {
		setState( { payload: null, error: false } );
		if ( ! campaignId ) {
			return undefined;
		}
		let live = true;
		getPreview( campaignId )
			.then(
				( payload ) => live && setState( { payload, error: false } )
			)
			.catch( () => live && setState( { payload: null, error: true } ) );
		return () => {
			live = false;
		};
	}, [ campaignId ] );
	return state;
}

export default function Edit( { attributes, setAttributes } ) {
	const { campaignId, layout, columns, showHero, template } = attributes;
	const campaigns = useCampaigns();
	const { payload, error } = usePreview( campaignId );
	// A product page block shows on its product pages, never through this block.
	const chosen = ( campaigns || [] ).find(
		( campaign ) => Number( campaign.id ) === Number( campaignId )
	);
	const chosenType =
		payload?.config?.type || chosen?.config?.type || chosen?.type || '';
	const productPageOnly = chosenType === 'fbt';

	const options = useMemo( () => {
		const list = ( campaigns || [] ).map( ( campaign ) => ( {
			value: String( campaign.id ),
			label: `${ campaign.title } (${ typeLabel(
				campaign.config ? campaign.config.type : campaign.type
			) })`,
		} ) );
		// A campaign that is no longer placeable stays selectable so the block still shows its name.
		if (
			campaignId &&
			! list.some( ( item ) => item.value === String( campaignId ) )
		) {
			list.unshift( {
				value: String( campaignId ),
				label: payload ? payload.title : `#${ campaignId }`,
			} );
		}
		return [
			{
				value: '0',
				label: __(
					'Choose a campaign…',
					'productboxes-mix-and-match-box-builder'
				),
			},
			...list,
		];
	}, [ campaigns, campaignId, payload ] );

	// The block's own settings win over the campaign's, as they do on the front end.
	const view = useMemo( () => {
		if ( ! payload ) {
			return null;
		}
		return {
			...payload,
			config: {
				...payload.config,
				design: {
					...payload.config.design,
					template: template || payload.config.design.template,
				},
			},
			view: {
				layout: layout !== 'default' ? layout : payload.view.layout,
				columns: columns > 0 ? columns : payload.view.columns,
				showHero: showHero && payload.view.showHero,
			},
		};
	}, [ payload, layout, columns, showHero, template ] );

	const blockProps = useBlockProps( {
		className: 'mmbb-root mmbb-builder',
		'data-theme': payload?.colors?.dark ? 'dark' : undefined,
		'data-template': template || payload?.config?.design?.template,
		style: payload?.colors?.vars,
	} );

	const picker = (
		<SelectControl
			__nextHasNoMarginBottom
			__next40pxDefaultSize
			label={ __( 'Campaign', 'productboxes-mix-and-match-box-builder' ) }
			help={ __(
				'Only active and scheduled campaigns are listed.',
				'productboxes-mix-and-match-box-builder'
			) }
			value={ String( campaignId || 0 ) }
			options={ options }
			onChange={ ( value ) =>
				setAttributes( { campaignId: Number( value ) } )
			}
		/>
	);

	return (
		<>
			<InspectorControls>
				<PanelBody
					title={ __(
						'Box builder',
						'productboxes-mix-and-match-box-builder'
					) }
				>
					{ picker }
					{ campaignId ? (
						<p>
							<a
								href={ editUrl( campaignId ) }
								target="_blank"
								rel="noreferrer"
							>
								{ __(
									'Edit box',
									'productboxes-mix-and-match-box-builder'
								) }
							</a>
						</p>
					) : null }
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __(
							'Template',
							'productboxes-mix-and-match-box-builder'
						) }
						value={ template || '' }
						options={ templateOptions() }
						onChange={ ( value ) =>
							setAttributes( { template: value } )
						}
					/>
					<ToggleGroupControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						isBlock
						label={ __(
							'Box summary',
							'productboxes-mix-and-match-box-builder'
						) }
						value={ layout }
						onChange={ ( value ) =>
							setAttributes( { layout: value } )
						}
					>
						<ToggleGroupControlOption
							value="default"
							label={ __(
								'Auto',
								'productboxes-mix-and-match-box-builder'
							) }
						/>
						<ToggleGroupControlOption
							value="panel"
							label={ __(
								'Panel',
								'productboxes-mix-and-match-box-builder'
							) }
						/>
						<ToggleGroupControlOption
							value="bar"
							label={ __(
								'Bar',
								'productboxes-mix-and-match-box-builder'
							) }
						/>
						<ToggleGroupControlOption
							value="both"
							label={ __(
								'Both',
								'productboxes-mix-and-match-box-builder'
							) }
						/>
					</ToggleGroupControl>
					<ToggleGroupControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						isBlock
						label={ __(
							'Products per row',
							'productboxes-mix-and-match-box-builder'
						) }
						value={ columns }
						onChange={ ( value ) =>
							setAttributes( { columns: Number( value ) } )
						}
					>
						<ToggleGroupControlOption
							value={ 0 }
							label={ __(
								'Auto',
								'productboxes-mix-and-match-box-builder'
							) }
						/>
						<ToggleGroupControlOption value={ 3 } label="3" />
						<ToggleGroupControlOption value={ 4 } label="4" />
						<ToggleGroupControlOption value={ 5 } label="5" />
					</ToggleGroupControl>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __(
							'Show the hero',
							'productboxes-mix-and-match-box-builder'
						) }
						help={ __(
							'Sticker, headline and countdown above the products.',
							'productboxes-mix-and-match-box-builder'
						) }
						checked={ showHero }
						onChange={ ( value ) =>
							setAttributes( { showHero: value } )
						}
					/>
					{ productPageOnly ? (
						<Notice status="warning" isDismissible={ false }>
							{ __(
								'Shows on product pages only.',
								'productboxes-mix-and-match-box-builder'
							) }
						</Notice>
					) : null }
					<Notice status="info" isDismissible={ false }>
						{ __(
							'Products, tiers and dates live in the campaign.',
							'productboxes-mix-and-match-box-builder'
						) }
					</Notice>
				</PanelBody>
			</InspectorControls>

			<div { ...blockProps }>
				{ ! campaignId ? (
					<Placeholder
						icon="products"
						label={ __(
							'ProductBoxes Box Builder',
							'productboxes-mix-and-match-box-builder'
						) }
						instructions={ __(
							'Choose a campaign to show on this page.',
							'productboxes-mix-and-match-box-builder'
						) }
					>
						{ campaigns === null ? <Spinner /> : picker }
						<Button
							variant="secondary"
							href={ NEW_URL }
							target="_blank"
						>
							{ __(
								'Create campaign',
								'productboxes-mix-and-match-box-builder'
							) }
						</Button>
					</Placeholder>
				) : null }
				{ campaignId && ! view && ! error && ! productPageOnly ? (
					<Spinner />
				) : null }
				{ productPageOnly ? (
					<Notice status="warning" isDismissible={ false }>
						{ __(
							'Shows on product pages only.',
							'productboxes-mix-and-match-box-builder'
						) }
					</Notice>
				) : null }
				{ campaignId && error && ! productPageOnly ? (
					<Notice status="warning" isDismissible={ false }>
						{ __(
							'This campaign could not be loaded. Pick another one, or check that it still exists.',
							'productboxes-mix-and-match-box-builder'
						) }
					</Notice>
				) : null }
				{ view && ! productPageOnly ? (
					<Builder key={ campaignId } payload={ view } preview />
				) : null }
			</div>
		</>
	);
}
