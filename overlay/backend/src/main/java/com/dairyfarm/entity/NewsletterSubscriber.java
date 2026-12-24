package com.dairyfarm.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;

@Entity
@Table(name = "newsletter_subscribers")
public class NewsletterSubscriber extends BaseEntity {
    @Column(nullable = false, unique = true)
    private String email;

    protected NewsletterSubscriber() {}
    public NewsletterSubscriber(String email) { this.email = email; }
}
