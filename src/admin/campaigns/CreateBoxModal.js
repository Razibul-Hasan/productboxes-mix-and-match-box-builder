import { Button, Modal, Notice, TextControl } from '@wordpress/components';
import { useId, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { addQueryArgs } from '@wordpress/url';
import { createCampaign } from '../api';
import { boxTypeTitle } from '../format';
import BoxTypeArt from './BoxTypeArt';
import { errorMessage } from '../hooks';
import { navigate } from '../navigate';

/**
 * The ways a discount can work. Ids are the stored `config.type` values.
 *
 * @return {Object[]} { id, title, description, example }.
 */
function boxTypes() {
	return [
		{
			id: 'tiered',
			title: boxTypeTitle( 'tiered' ),
			description: __(
				'Shoppers fill one box. The more they add, the more they save.',
				'productboxes-mix-and-match-box-builder'
			),
			example: __(
				'4 items 10% off, 6 items 15%',
				'productboxes-mix-and-match-box-builder'
			),
		},
		{
			id: 'fixed',
			title: boxTypeTitle( 'fixed' ),
			description: __(
				'Shoppers pick a box size, like a 6-pack, then fill every slot.',
				'productboxes-mix-and-match-box-builder'
			),
			example: __(
				'Box of 4, 6 or 12',
				'productboxes-mix-and-match-box-builder'
			),
		},
		{
			id: 'bundle',
			title: boxTypeTitle( 'bundle' ),
			description: __(
				'Shoppers pick a set number of items for one fixed price.',
				'productboxes-mix-and-match-box-builder'
			),
			example: __(
				'Any 3 for one price',
				'productboxes-mix-and-match-box-builder'
			),
		},
		{
			id: 'curated',
			title: boxTypeTitle( 'curated' ),
			description: __(
				'A ready-made set you choose. Taking the whole set saves most.',
				'productboxes-mix-and-match-box-builder'
			),
			example: __(
				'Full set = 10% off',
				'productboxes-mix-and-match-box-builder'
			),
		},
		{
			id: 'fbt',
			title: boxTypeTitle( 'fbt' ),
			description: __(
				'Extra items shoppers tick under Add to cart on a product page.',
				'productboxes-mix-and-match-box-builder'
			),
			example: __(
				'Add 2 more, save 10%',
				'productboxes-mix-and-match-box-builder'
			),
		},
		{
			id: 'quiz',
			title: boxTypeTitle( 'quiz' ),
			description: __(
				'A few questions, then a set picked for each shopper.',
				'productboxes-mix-and-match-box-builder'
			),
			example: __(
				'3 questions, 1 set',
				'productboxes-mix-and-match-box-builder'
			),
		},
	];
}

/**
 * "Create a box": a name and how the discount works. Creating saves a draft
 * through POST /campaigns and opens the editor at the products step.
 *
 * @param {Object}   props
 * @param {Function} props.onClose Close without creating anything.
 */
export default function CreateBoxModal( { onClose } ) {
	const [ name, setName ] = useState( '' );
	const [ type, setType ] = useState( 'tiered' );
	const [ busy, setBusy ] = useState( false );
	const [ error, setError ] = useState( '' );
	const formId = 'mmbb-box-type' + useId().replace( /:/g, '' );

	const create = ( event ) => {
		event.preventDefault();
		if ( busy ) {
			return;
		}
		setBusy( true );
		setError( '' );
		createCampaign( 'blank', name.trim(), type )
			.then( ( campaign ) => {
				navigate(
					addQueryArgs( campaign.edit_url, { step: 'products' } )
				);
			} )
			.catch( ( e ) => {
				setBusy( false );
				setError(
					errorMessage(
						e,
						__(
							'The box could not be created. Try again.',
							'productboxes-mix-and-match-box-builder'
						)
					)
				);
			} );
	};

	return (
		<Modal
			title={ __(
				'Create a box',
				'productboxes-mix-and-match-box-builder'
			) }
			onRequestClose={ busy ? () => {} : onClose }
			className="mmbb-app-modal mmbb-type-modal"
			size="large"
			focusOnMount="firstContentElement"
		>
			<form className="mmbb-app-modal__form" onSubmit={ create }>
				<div className="mmbb-app-modal__body">
					{ error ? (
						<Notice status="error" isDismissible={ false }>
							{ error }
						</Notice>
					) : null }
					<TextControl
						__next40pxDefaultSize
						__nextHasNoMarginBottom
						label={ __(
							'Box name',
							'productboxes-mix-and-match-box-builder'
						) }
						help={ __(
							'Shoppers see it as the headline until you write one in Look.',
							'productboxes-mix-and-match-box-builder'
						) }
						placeholder={ __(
							'Holiday treat box',
							'productboxes-mix-and-match-box-builder'
						) }
						value={ name }
						maxLength={ 200 }
						onChange={ setName }
					/>
					<fieldset className="mmbb-type-cards">
						<legend className="mmbb-app-label">
							{ __(
								'How does the discount work?',
								'productboxes-mix-and-match-box-builder'
							) }
						</legend>
						<div className="mmbb-type-cards__grid">
							{ boxTypes().map( ( option ) => (
								<label
									key={ option.id }
									htmlFor={ `${ formId }-${ option.id }` }
									className={
										'mmbb-type-card' +
										( type === option.id
											? ' is-selected'
											: '' )
									}
								>
									<input
										id={ `${ formId }-${ option.id }` }
										className="mmbb-type-card__input"
										type="radio"
										name={ formId }
										value={ option.id }
										checked={ type === option.id }
										onChange={ () => setType( option.id ) }
									/>
									<span className="mmbb-type-card__art">
										<BoxTypeArt type={ option.id } />
									</span>
									<span className="mmbb-type-card__text">
										<b>{ option.title }</b>
										<span className="mmbb-type-card__desc">
											{ option.description }
										</span>
										<span className="mmbb-type-card__example">
											{ option.example }
										</span>
									</span>
								</label>
							) ) }
						</div>
					</fieldset>
				</div>
				<div className="mmbb-app-modal__foot">
					<p className="mmbb-type-cards__note">
						{ __(
							'Next you pick products, set the discount and choose a look. Nothing goes live until you publish.',
							'productboxes-mix-and-match-box-builder'
						) }
					</p>
					<Button
						__next40pxDefaultSize
						variant="tertiary"
						onClick={ onClose }
						disabled={ busy }
					>
						{ __(
							'Cancel',
							'productboxes-mix-and-match-box-builder'
						) }
					</Button>
					<Button
						__next40pxDefaultSize
						variant="primary"
						type="submit"
						isBusy={ busy }
						aria-disabled={ busy }
					>
						{ __(
							'Create and pick products',
							'productboxes-mix-and-match-box-builder'
						) }
					</Button>
				</div>
			</form>
		</Modal>
	);
}
