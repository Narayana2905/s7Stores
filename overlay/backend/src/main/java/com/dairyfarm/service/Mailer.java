package com.dairyfarm.service;

import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Component;

/** Sends mail when SMTP is configured; otherwise writes it to the log (local use). */
@Component
public class Mailer {
    private final ObjectProvider<JavaMailSender> sender;

    @Value("${OWNER_EMAIL:}")
    private String owner;
    @Value("${SPRING_MAIL_HOST:}")
    private String host;
    @Value("${SPRING_MAIL_USERNAME:}")
    private String from;

    public Mailer(ObjectProvider<JavaMailSender> sender) { this.sender = sender; }

    public void notifyOwner(String subject, String text) {
        if (!owner.isBlank()) send(owner, subject, text);
    }

    public void send(String to, String subject, String text) {
        JavaMailSender mail = sender.getIfAvailable();
        if (host.isBlank() || mail == null) {
            LoggerFactory.getLogger(Mailer.class).info("Mail to {} | {} | {}", to, subject, text);
            return;
        }
        try {
            SimpleMailMessage message = new SimpleMailMessage();
            if (!from.isBlank()) message.setFrom(from);
            message.setTo(to);
            message.setSubject(subject);
            message.setText(text);
            mail.send(message);
        } catch (RuntimeException e) {
            LoggerFactory.getLogger(Mailer.class).warn("Mail failed: {}", e.getMessage());
        }
    }
}
