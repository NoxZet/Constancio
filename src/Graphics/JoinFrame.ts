import WSUser from "Network/WSUser";
import { addElementClass } from "./lib";

export default class JoinFrame {
	private frameRoot: HTMLFormElement;
	private roomInput: HTMLInputElement;
	private usernameInput: HTMLInputElement;
	private submitButton: HTMLButtonElement;

	constructor(
		private root: HTMLBodyElement,
		private wsUser: WSUser,
	) {
		const searchParams = new URLSearchParams(window.location.search);

		this.frameRoot = addElementClass(root, 'form', undefined, 'join-frame');
		this.frameRoot.action = '';

		// Room
		const roomTitle = addElementClass(this.frameRoot, 'div', 'form-field-title');
		roomTitle.innerText = 'Room id:';
		this.roomInput = addElementClass(this.frameRoot, 'input', 'form-field-input', 'room-input');
		this.roomInput.type = 'text';
		this.roomInput.value = searchParams.get('room') ?? '';

		// Player name
		const usernameTitle = addElementClass(this.frameRoot, 'div', 'form-field-title');
		usernameTitle.innerText = 'Username:';
		this.usernameInput = addElementClass(this.frameRoot, 'input', 'form-field-input', 'nickname-input');
		this.usernameInput.type = 'text';
		this.usernameInput.value = window.localStorage.getItem('username') ?? '';
		this.usernameInput.focus();

		// Join button
		this.submitButton = addElementClass(this.frameRoot, 'button', 'form-join-submit', 'join-submit');
		this.submitButton.type = 'submit';
		this.submitButton.innerText = 'Join';

		// Submit logic
		this.frameRoot.addEventListener('submit', e => {
			const roomName = this.roomInput.value.toUpperCase();
			const username = this.usernameInput.value;
			if (!roomName.match(/^[A-Z]{4}$/)) {
				alert('Invalid room name');
			} else if (username.length < 3 || username.length > 15) {
				alert('Username must be between 3 and 15 characters long');
			} else {
				window.localStorage.setItem('username', username);
				wsUser.send('join:' + roomName + ':' + username);
				this.submitButton.disabled = true;
			}
			e.preventDefault();
		});
	}

	reactivate() {
		this.submitButton.disabled = false;
	}
}