package com.playstats.common;

/** Thrown when a request conflicts with existing data (HTTP 409). */
public class ConflictException extends RuntimeException {

	public ConflictException(String message) {
		super(message);
	}

}
