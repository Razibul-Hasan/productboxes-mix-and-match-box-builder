import { Button, Modal } from '@wordpress/components';
import { __, _n, sprintf } from '@wordpress/i18n';

/**
 * Confirm deleting boxes from the trash for good: some of them (`boxes`), or
 * the whole trash (`count` with `all`).
 *
 * @param {Object}   props
 * @param {Object[]} props.boxes     Trashed boxes to delete, when not emptying the trash.
 * @param {boolean}  props.all       Empty the whole trash.
 * @param {number}   props.count     Boxes in the trash, for "Empty trash".
 * @param {boolean}  props.busy      The request is running.
 * @param {Function} props.onCancel  Close without doing anything.
 * @param {Function} props.onConfirm Delete them.
 */
export default function PurgeDialog( {
	boxes = [],
	all = false,
	count = 0,
	busy,
	onCancel,
	onConfirm,
} ) {
	let title;
	if ( all ) {
		title = __(
			'Empty the trash?',
			'productboxes-mix-and-match-box-builder'
		);
	} else if ( boxes.length === 1 ) {
		title = sprintf(
			/* translators: %s: Box name. */
			__(
				'Delete “%s” permanently?',
				'productboxes-mix-and-match-box-builder'
			),
			boxes[ 0 ].title
		);
	} else {
		title = sprintf(
			/* translators: %d: Number of boxes. */
			_n(
				'Delete %d box permanently?',
				'Delete %d boxes permanently?',
				boxes.length,
				'productboxes-mix-and-match-box-builder'
			),
			boxes.length
		);
	}
	const n = all ? count : boxes.length;

	return (
		<Modal
			title={ title }
			onRequestClose={ busy ? () => {} : onCancel }
			className="mmbb-app-modal"
			size="small"
		>
			<div className="mmbb-app-modal__body">
				<p>
					{ sprintf(
						/* translators: %d: Number of boxes. */
						_n(
							'%d box and its settings will be gone for good. This cannot be undone.',
							'%d boxes and their settings will be gone for good. This cannot be undone.',
							n,
							'productboxes-mix-and-match-box-builder'
						),
						n
					) }
				</p>
				<p>
					{ __(
						'Past orders keep their box details, and sales stay in Analytics.',
						'productboxes-mix-and-match-box-builder'
					) }
				</p>
			</div>
			<div className="mmbb-app-modal__foot">
				<Button
					__next40pxDefaultSize
					variant="tertiary"
					onClick={ onCancel }
					disabled={ busy }
				>
					{ __( 'Cancel', 'productboxes-mix-and-match-box-builder' ) }
				</Button>
				<Button
					__next40pxDefaultSize
					variant="primary"
					isDestructive
					isBusy={ busy }
					aria-disabled={ busy }
					onClick={ busy ? undefined : onConfirm }
				>
					{ all
						? __(
								'Empty trash',
								'productboxes-mix-and-match-box-builder'
						  )
						: __(
								'Delete permanently',
								'productboxes-mix-and-match-box-builder'
						  ) }
				</Button>
			</div>
		</Modal>
	);
}
